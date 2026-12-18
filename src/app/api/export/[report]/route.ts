import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { reportRows } from "@/lib/report-data";
import { PDF_ROW_LIMIT, canExport, cellText, parseFormat, reportByKey, scopeColumns } from "@/lib/reports";
import { buildXlsx } from "@/lib/xlsx";
import { tablePdf } from "@/lib/pdf";
import { formatDateTime, toCsv, todayInAcademy } from "@/lib/utils";

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Exports a report as CSV, Excel (.xlsx) or PDF.
 * 1. the role must be allowed for the report (lib/reports.ts), otherwise 403;
 * 2. rows are read with the caller's session, so RLS limits them to what the caller may see;
 * 3. columns are cut to the role's whitelist (no contact details or fees for mentors/students);
 * 4. every export is written to the audit log (report, format, row count).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ report: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  if (user.mfaSetupRequired) return NextResponse.json({ error: "Set up two-step sign-in on your Account page first" }, { status: 403 });
  const { report } = await params;
  const def = reportByKey(report);
  if (!def) return NextResponse.json({ error: "Unknown report" }, { status: 404 });
  if (!canExport(def, user.role)) return NextResponse.json({ error: "You cannot export this report" }, { status: 403 });
  const sp = request.nextUrl.searchParams;
  const format = parseFormat(sp.get("format"));
  const fromDay = ISO_DAY.test(sp.get("from") ?? "") ? sp.get("from")! : null;
  const toDay = ISO_DAY.test(sp.get("to") ?? "") ? sp.get("to")! : null;
  const filters = {
    batch: UUID.test(sp.get("batch") ?? "") ? sp.get("batch")! : null,
    from: fromDay ? new Date(`${fromDay}T00:00:00+05:30`).toISOString() : null,
    to: toDay ? new Date(`${toDay}T23:59:59+05:30`).toISOString() : null,
    fromDay, toDay, q: sp.get("q"), status: sp.get("status"),
  };
  const supabase = await createClient();
  const raw = await reportRows(supabase, report, filters);
  if (!raw) return NextResponse.json({ error: "Unknown report" }, { status: 404 });
  const rows = scopeColumns(def, user.role, raw);
  const headers = rows.length ? Object.keys(rows[0]!) : (def.access[user.role] === "*" ? [] : (def.access[user.role] as string[]));
  await supabase.rpc("log_action", { p_action: "export", p_entity: report, p_entity_id: "", p_details: { rows: rows.length, format, role: user.role } });

  const title = user.role === "student" ? def.studentTitle ?? def.title : def.title;
  const name = `briwon-${report}-${todayInAcademy()}`;
  const common = { "Cache-Control": "private, no-store" };
  if (format === "xlsx") {
    const body = buildXlsx(title, headers, rows.map((r) => headers.map((h) => r[h] ?? null)));
    return new NextResponse(Buffer.from(body), { headers: { ...common, "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}.xlsx"` } });
  }
  if (format === "pdf") {
    const cut = rows.slice(0, PDF_ROW_LIMIT);
    const range = fromDay || toDay ? ` · ${fromDay ?? "start"} to ${toDay ?? "today"}` : "";
    const body = await tablePdf({
      title: `Briwon Academy · ${title}`,
      subtitle: `${rows.length} record${rows.length === 1 ? "" : "s"}${range}${rows.length > cut.length ? ` · first ${cut.length} shown, use Excel for all` : ""}`,
      headers, rows: cut.map((r) => headers.map((h) => cellText(r[h]))),
      footer: `Generated ${formatDateTime(new Date().toISOString())} for ${user.fullName} (${user.role === "trainer" ? "mentor" : user.role}). Confidential.`,
    });
    return new NextResponse(Buffer.from(body), { headers: { ...common, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}.pdf"` } });
  }
  const csv = "﻿" + (toCsv(rows) || "no records");
  return new NextResponse(csv, { headers: { ...common, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"` } });
}
