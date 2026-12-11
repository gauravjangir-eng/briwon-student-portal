// Briwon Academy · READ-ONLY backup of Supabase Storage files.
// Database backups (daily or PITR) do NOT include Storage files, so this copies
// every object of the portal's buckets to a local folder. It only lists and
// downloads; it never uploads, moves or deletes anything.
//
// Usage:
//   NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
//     node scripts/backup/storage-backup.mjs [outDir]
// The service-role key is secret: set it only in your terminal, never commit it.
import { createClient } from "@supabase/supabase-js";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY."); process.exit(1); }
const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
const out = process.argv[2] || `backups/storage-${stamp}`;
const sb = createClient(url, key, { auth: { persistSession: false } });

async function walk(bucket, prefix = "") {
  const files = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await sb.storage.from(bucket).list(prefix, { limit: 1000, offset });
    if (error) throw new Error(`${bucket}/${prefix}: ${error.message}`);
    for (const item of data) {
      const path = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) files.push(...(await walk(bucket, path))); // folder
      else files.push(path);
    }
    if (data.length < 1000) break;
  }
  return files;
}

const { data: buckets, error } = await sb.storage.listBuckets();
if (error) { console.error(error.message); process.exit(1); }
let total = 0, failed = 0;
const manifest = [];
for (const b of buckets) {
  const files = await walk(b.name);
  for (const f of files) {
    const { data, error: e } = await sb.storage.from(b.name).download(f);
    if (e) { failed++; console.error(`FAILED ${b.name}/${f}: ${e.message}`); continue; }
    const buf = Buffer.from(await data.arrayBuffer());
    const dest = join(out, b.name, f);
    await mkdir(dirname(dest), { recursive: true });
    await writeFile(dest, buf);
    manifest.push({ bucket: b.name, path: f, bytes: buf.length });
    total++;
  }
  console.log(`${b.name}: ${files.length} file(s)`);
}
await mkdir(out, { recursive: true });
await writeFile(join(out, "manifest.json"), JSON.stringify({ created_at: new Date().toISOString(), files: manifest }, null, 2));
console.log(`Saved ${total} file(s) to ${out}${failed ? `, ${failed} failed` : ""}.`);
process.exit(failed ? 1 : 0);
