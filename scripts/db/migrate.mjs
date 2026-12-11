// Applies new files in supabase/migrations to the production Supabase database.
//
//   SUPABASE_DB_URL=postgresql://... node scripts/db/migrate.mjs           # apply
//   SUPABASE_DB_URL=postgresql://... DRY_RUN=1 node scripts/db/migrate.mjs # only show the plan
//
// It keeps track of what ran in supabase_migrations.schema_migrations, the same table the
// Supabase CLI uses, so `supabase migration list` keeps working. Each migration runs in its
// own transaction: if one fails, nothing from it is kept and the run stops there.
//
// Older migrations (up to BASELINE_CUTOFF) were run by hand before this existed. For those a
// probe (baseline-probes.mjs) checks whether the database already has them; if so they are
// only recorded, never run a second time.

import { readFileSync, readdirSync, appendFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { probes, BASELINE_CUTOFF } from "./baseline-probes.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = join(here, "..", "..", "supabase", "migrations");
const DRY_RUN = ["1", "true", "yes"].includes(String(process.env.DRY_RUN || "").toLowerCase());
const inActions = !!process.env.GITHUB_ACTIONS;

const summary = [];
const say = (line) => {
  console.log(line);
  summary.push(line);
};
const notice = (msg) => (inActions ? console.log(`::notice::${msg}`) : console.log(msg));
const fail = (msg) => {
  if (inActions) console.log(`::error::${msg}`);
  else console.error(msg);
  summary.push(`**Failed:** ${msg}`);
  flushSummary();
  process.exit(1);
};
function flushSummary() {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join("\n") + "\n");
}

const definedFunctions = (sql) =>
  new Set([...sql.matchAll(/create\s+(?:or\s+replace\s+)?function\s+public\.([a-z_0-9]+)/gi)].map((m) => m[1].toLowerCase()));

const url = process.env.SUPABASE_DB_URL;
if (!url) fail("SUPABASE_DB_URL is not set. Add it under GitHub repo Settings > Secrets and variables > Actions.");

const files = readdirSync(MIGRATIONS_DIR)
  .filter((f) => /^\d{14}_.+\.sql$/.test(f))
  .sort()
  .map((file) => {
    const sql = readFileSync(join(MIGRATIONS_DIR, file), "utf8");
    return { file, version: file.slice(0, 14), name: file.slice(15, -4), sql, fns: definedFunctions(sql) };
  });

const ssl = process.env.PGSSLMODE === "disable" ? false : { rejectUnauthorized: false }; // Supabase requires TLS; "disable" is only for a local test database.
const newClient = (connectionString) =>
  new pg.Client({ connectionString, ssl, application_name: "briwon-auto-migrate", connectionTimeoutMillis: 10000 });

// Supabase's "Direct connection" host (db.<ref>.supabase.co) only has an IPv6 address, which
// GitHub's runners cannot reach. If that is what the secret holds, try the same project
// through Supabase's session pooler instead (same database, same password).
function poolerCandidates(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return [];
  }
  const m = /^db\.([a-z0-9]+)\.supabase\.co$/.exec(u.hostname);
  if (!m) return [];
  const ref = m[1];
  const regions = [
    "ap-southeast-2", "ap-south-1", "ap-southeast-1", "ap-northeast-1", "ap-northeast-2",
    "us-east-1", "us-east-2", "us-west-1", "us-west-2", "ca-central-1", "sa-east-1",
    "eu-west-1", "eu-west-2", "eu-west-3", "eu-central-1", "eu-central-2", "eu-north-1",
  ];
  const out = [];
  for (const region of regions) {
    for (const prefix of ["aws-0", "aws-1"]) {
      const c = new URL(raw);
      c.hostname = `${prefix}-${region}.pooler.supabase.com`;
      c.port = "5432";
      c.username = `${decodeURIComponent(u.username || "postgres")}.${ref}`;
      out.push(c.toString());
    }
  }
  return out;
}

// Prints the shape of the connection string with the password hidden, so a wrong secret can
// be diagnosed from the Actions log without exposing it.
function describeUrl(raw) {
  const lines = [];
  if (raw !== raw.trim()) lines.push("- WARNING: the secret has spaces or a line break at the start or end");
  let u;
  try {
    u = new URL(raw.trim());
  } catch {
    return [...lines, "- The secret is not a valid URL (often a password with @ # / ? : characters that are not URL-encoded)"];
  }
  const pw = decodeURIComponent(u.password || "");
  const user = decodeURIComponent(u.username || "");
  lines.push(`- scheme: ${u.protocol.replace(":", "")}`);
  lines.push(`- host: ${u.hostname}${/^db\.[a-z0-9]+\.supabase\.co$/.test(u.hostname) ? "  <- Direct connection (IPv6 only, GitHub cannot reach it)" : /pooler\.supabase\.com$/.test(u.hostname) ? "  (pooler, good)" : !/supabase\.(co|com)$/.test(u.hostname) ? "  <- not a Supabase host; the password probably contains @ # / ? that must be URL-encoded" : ""}`);
  lines.push(`- port: ${u.port || "(none, defaults to 5432)"}${u.port === "6543" ? "  <- Transaction pooler; use the Session pooler (5432)" : ""}`);
  lines.push(`- username: ${user.replace(/^(postgres)\.([a-z0-9]{4})[a-z0-9]*$/, "$1.$2…")}${/pooler/.test(u.hostname) && !/^postgres\.[a-z0-9]+$/.test(user) ? "  <- pooler needs postgres.<project-ref>" : ""}`);
  lines.push(`- database: ${u.pathname.replace("/", "") || "(none)"}`);
  lines.push(`- password: ${pw.length} characters${/YOUR-PASSWORD/i.test(pw) ? "  <- still the [YOUR-PASSWORD] placeholder" : ""}${/^\[.*\]$/.test(pw) ? "  <- wrapped in [ ] brackets; remove them" : ""}${/\s/.test(pw) ? "  <- contains a space" : ""}`);
  return lines;
}

let client = newClient(url);
try {
  await client.connect();
} catch (e) {
  const candidates = poolerCandidates(url);
  let connected = false;
  const reasons = new Map();
  if (!candidates.length) console.log("The connection string is not a Supabase direct-connection URL (or could not be parsed), so no pooler retry.");
  for (const candidate of candidates) {
    const c = newClient(candidate);
    try {
      await c.connect();
      client = c;
      connected = true;
      console.log(`Direct host not reachable from GitHub; connected through the session pooler (${new URL(candidate).hostname}).`);
      break;
    } catch (err) {
      // Error text only (never the connection string): e.g. "Tenant or user not found".
      const region = new URL(candidate).hostname.split(".")[0];
      reasons.set(err.message, [...(reasons.get(err.message) || []), region]);
      await c.end().catch(() => {});
    }
  }
  for (const [reason, where] of reasons) console.log(`Pooler retry: "${reason}" on ${where.length} host(s), e.g. ${where.slice(0, 3).join(", ")}`);
  console.log("Connection string shape (password hidden):\n" + describeUrl(url).join("\n"));
  const wrongPassword = [...reasons.keys()].some((r) => /password authentication failed/i.test(r));
  if (!connected && wrongPassword) {
    fail("Supabase found the project but rejected the database password in SUPABASE_DB_URL. Put the real password in place of [YOUR-PASSWORD] (without the square brackets), or reset it in Supabase > Project Settings > Database and update the secret.");
  }
  if (!connected) {
    fail(`Could not connect to the database: ${e.message}. Use the "Session pooler" connection string from Supabase > Connect.`);
  }
}

// Do not hang behind a busy table on the live site; give up and retry on the next run instead.
await client.query("set lock_timeout = '15s'; set statement_timeout = '10min';");
// A dry run is read-only: it does not even create the history table.
const { rows: [{ hasHistory }] } = await client.query(
  "select to_regclass('supabase_migrations.schema_migrations') is not null as \"hasHistory\"",
);
if (DRY_RUN) {
  await client.query("set default_transaction_read_only = on");
} else if (!hasHistory) {
  await client.query(`
    create schema if not exists supabase_migrations;
    create table if not exists supabase_migrations.schema_migrations (
      version text primary key,
      statements text[],
      name text
    );
  `);
}

const { rows } = hasHistory || !DRY_RUN
  ? await client.query("select version from supabase_migrations.schema_migrations")
  : { rows: [] };
const recorded = new Set(rows.map((r) => r.version));

// Build the plan.
const plan = [];
for (const m of files) {
  if (recorded.has(m.version)) {
    plan.push({ ...m, action: "done" });
    continue;
  }
  if (m.version <= BASELINE_CUTOFF) {
    const probe = probes[m.version];
    if (!probe) fail(`${m.file} is an old migration with no baseline probe. Add one to scripts/db/baseline-probes.mjs.`);
    let present;
    try {
      ({ rows: [{ present }] } = await client.query(`select (${probe}) as present`));
    } catch (e) {
      fail(`Could not check whether ${m.file} is already applied: ${e.message}`);
    }
    plan.push({ ...m, action: present ? "record" : "apply" });
  } else {
    plan.push({ ...m, action: "apply" });
  }
}

// Running an old migration after a newer one that replaces the same function would put the
// old version of that function back. Stop instead of silently doing that.
const conflicts = [];
plan.forEach((m, i) => {
  if (m.action !== "apply") return;
  for (const later of plan.slice(i + 1)) {
    if (later.action === "apply") continue;
    const shared = [...m.fns].filter((f) => later.fns.has(f));
    if (shared.length) conflicts.push(`${m.file} would overwrite ${shared.join(", ")} from the newer ${later.file}`);
  }
});

const toApply = plan.filter((m) => m.action === "apply");
const toRecord = plan.filter((m) => m.action === "record");
say(`## Supabase migrations ${DRY_RUN ? "(dry run, nothing changed)" : ""}`);
say(`- Already recorded: ${plan.filter((m) => m.action === "done").length}`);
say(`- Already in the database, will only be recorded: ${toRecord.length}`);
say(`- Will run now: ${toApply.length}`);
for (const m of toRecord) notice(`record only (already in database): ${m.file}`);
for (const m of toApply) notice(`will run: ${m.file}`);
if (toApply.length) say("\n" + toApply.map((m) => `- run \`${m.file}\``).join("\n"));
if (conflicts.length) {
  for (const c of conflicts) say(`- ⚠️ ${c}`);
  fail("Some old migrations would overwrite newer functions. Nothing was changed. Ask Claude to fix the order.");
}
if (DRY_RUN) {
  flushSummary();
  await client.end();
  process.exit(0);
}

const record = (m) =>
  client.query(
    "insert into supabase_migrations.schema_migrations (version, name, statements) values ($1, $2, $3) on conflict (version) do nothing",
    [m.version, m.name, [m.sql]],
  );

for (const m of plan) {
  if (m.action === "done") continue;
  if (m.action === "record") {
    await record(m);
    continue;
  }
  console.log(`Running ${m.file} ...`);
  try {
    await client.query("begin");
    await client.query(m.sql);
    await record(m);
    await client.query("commit");
    say(`- ✅ ${m.file}`);
  } catch (e) {
    await client.query("rollback").catch(() => {});
    fail(`${m.file} failed and was rolled back: ${e.message}`);
  }
}

say(toApply.length ? "\nAll migrations applied." : "\nDatabase is already up to date.");
flushSummary();
await client.end();
