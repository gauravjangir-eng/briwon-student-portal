/**
 * E. Digital library and F. Student portfolio. LOCAL disposable Supabase only.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";

const URL = process.env.SUPABASE_TEST_URL ?? "http://127.0.0.1:54321";
const ANON = process.env.SUPABASE_TEST_ANON_KEY ?? "";
const SERVICE = process.env.SUPABASE_TEST_SERVICE_KEY ?? "";
const run = Boolean(ANON && SERVICE && /127\.0\.0\.1|localhost/.test(URL) && process.env.SUPABASE_TEST_DISPOSABLE_DB === "1");
const PASSWORD = "Briwon@2026";
const FSWD_COURSE = "c0000000-0000-0000-0000-000000000001";
const UIUX_COURSE = "c0000000-0000-0000-0000-000000000002";
const AARAV = "50000000-0000-0000-0000-000000000001";

async function signIn(email: string) {
  const c = createClient(URL, ANON, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return c;
}
const pdf = new Blob(["%PDF-1.4 test"], { type: "application/pdf" });

describe.skipIf(!run)("E · digital library", () => {
  let admin: SupabaseClient, trainer: SupabaseClient, trainer2: SupabaseClient, student2: SupabaseClient, student4: SupabaseClient, service: SupabaseClient;
  beforeAll(async () => {
    [admin, trainer, trainer2, student2, student4] = await Promise.all(["admin", "trainer", "trainer2", "student2", "student4"].map((u) => signIn(`${u}@example.com`)));
    service = createClient(URL, SERVICE, { auth: { persistSession: false } });
    await service.from("library_items").delete().like("title", "TEST LIB %");
  });

  it("a mentor adds a file for a course they teach; it waits for admin approval and students cannot see it yet", async () => {
    const id = randomUUID();
    const path = `${id}/notes.pdf`;
    expect((await trainer.storage.from("library-files").upload(path, pdf, { contentType: "application/pdf" })).error).toBeNull();
    // mentor cannot publish directly
    const direct = await trainer.from("library_items").insert({ id, title: "TEST LIB html notes", category: "notes", course_id: FSWD_COURSE, source: "file", file_path: path, file_name: "notes.pdf", status: "published" });
    expect(direct.error?.message).toMatch(/admin publishes/);
    const ins = await trainer.from("library_items").insert({ id, title: "TEST LIB html notes", category: "notes", course_id: FSWD_COURSE, source: "file", file_path: path, file_name: "notes.pdf", status: "pending_approval", tags: ["HTML", " html ", "basics"] }).select("status, uploaded_by_name, tags, version").single();
    expect(ins.error).toBeNull();
    expect(ins.data).toMatchObject({ status: "pending_approval", version: 1 });
    expect(ins.data!.tags.sort()).toEqual(["basics", "html"]);
    expect((await student2.from("library_items").select("id").eq("id", id)).data).toHaveLength(0);
    expect((await student2.storage.from("library-files").createSignedUrl(path, 60)).error).not.toBeNull();
    expect((await student2.rpc("record_library_download", { p_item: id })).error).not.toBeNull();
  });

  it("mentors cannot add items for courses they do not teach", async () => {
    const r = await trainer2.from("library_items").insert({ title: "TEST LIB wrong course", course_id: FSWD_COURSE, source: "link", url: "https://example.org/x", status: "draft" });
    expect(r.error).not.toBeNull();
  });

  it("after admin publishes, enrolled students open it (logged and counted); other courses' students cannot", async () => {
    const { data: item } = await admin.from("library_items").select("id, file_path").eq("title", "TEST LIB html notes").single();
    expect((await admin.from("library_items").update({ status: "published" }).eq("id", item!.id).select("approved_by, published_at").single()).data!.published_at).not.toBeNull();
    const dl = await student2.rpc("record_library_download", { p_item: item!.id });
    expect(dl.error).toBeNull();
    expect(dl.data).toMatchObject({ source: "file", path: item!.file_path });
    expect((await student2.storage.from("library-files").createSignedUrl(item!.file_path!, 60)).error).toBeNull();
    expect((await student4.from("library_items").select("id").eq("id", item!.id)).data).toHaveLength(0);
    expect((await student4.storage.from("library-files").createSignedUrl(item!.file_path!, 60)).error).not.toBeNull();
    const { data: after } = await admin.from("library_items").select("download_count").eq("id", item!.id).single();
    expect(after!.download_count).toBe(1);
    expect((await student2.from("library_downloads").select("item_id").eq("item_id", item!.id)).data).toHaveLength(1);
    // students never see who else downloaded, nor version history
    expect((await student2.from("library_item_versions").select("id").eq("item_id", item!.id)).data).toHaveLength(0);
    // students cannot change items
    expect((await student2.from("library_items").update({ title: "hacked" }).eq("id", item!.id).select("id")).data ?? []).toHaveLength(0);
  });

  it("a new version keeps the history; mentors cannot edit a published item", async () => {
    const { data: item } = await admin.from("library_items").select("id").eq("title", "TEST LIB html notes").single();
    const p2 = `${item!.id}/notes-v2.pdf`;
    await admin.storage.from("library-files").upload(p2, pdf, { contentType: "application/pdf" });
    const v = await admin.rpc("add_library_version", { p_item: item!.id, p_path: p2, p_name: "notes-v2.pdf", p_size: 13, p_mime: "application/pdf", p_note: "Fixed typos" });
    expect(v.data).toBe(2);
    const { data: versions } = await trainer.from("library_item_versions").select("version, change_note").eq("item_id", item!.id).order("version");
    expect(versions).toEqual([{ version: 1, change_note: "First upload" }, { version: 2, change_note: "Fixed typos" }]);
    expect((await trainer.from("library_items").update({ title: "TEST LIB changed" }).eq("id", item!.id).select("id")).data ?? []).toHaveLength(0);
    // a file must sit in the item's own folder
    const bad = await admin.from("library_items").update({ file_path: "someone-else/x.pdf" }).eq("id", item!.id);
    expect(bad.error).not.toBeNull();
  });

  it("general links are visible to every student once published; drafts never", async () => {
    const r = await admin.from("library_items").insert({ title: "TEST LIB MDN reference", category: "reference", source: "link", url: "https://developer.mozilla.org/", status: "published" }).select("id").single();
    expect(r.error).toBeNull();
    expect((await student4.from("library_items").select("id").eq("id", r.data!.id)).data).toHaveLength(1);
    const d = await admin.from("library_items").insert({ title: "TEST LIB draft", source: "link", url: "https://example.org/", status: "draft" }).select("id").single();
    expect((await student4.from("library_items").select("id").eq("id", d.data!.id)).data).toHaveLength(0);
    // link + file at once is refused
    expect((await admin.from("library_items").insert({ title: "TEST LIB both", source: "link", url: "https://example.org/", file_path: "x/y.pdf" })).error).not.toBeNull();
    // a batch from another course is refused
    expect((await admin.from("library_items").insert({ title: "TEST LIB batch mismatch", source: "link", url: "https://example.org/", course_id: UIUX_COURSE, batch_id: "b0000000-0000-0000-0000-000000000001" })).error?.message).toMatch(/batch must belong/);
  });
});

describe.skipIf(!run)("F · student portfolio", () => {
  let admin: SupabaseClient, trainer: SupabaseClient, student: SupabaseClient, student2: SupabaseClient, anon: SupabaseClient, service: SupabaseClient;
  const slug = "aarav-test";
  beforeAll(async () => {
    [admin, trainer, student, student2] = await Promise.all(["admin", "trainer", "student", "student2"].map((u) => signIn(`${u}@example.com`)));
    anon = createClient(URL, ANON, { auth: { persistSession: false } });
    service = createClient(URL, SERVICE, { auth: { persistSession: false } });
    await service.from("portfolios").delete().in("slug", [slug, "diya-test"]);
  });

  it("a student creates only their own portfolio, always private first", async () => {
    expect((await student2.from("portfolios").insert({ student_id: AARAV, slug: "diya-test", display_name: "Fake" })).error).not.toBeNull();
    const r = await student.from("portfolios").insert({ student_id: AARAV, slug, display_name: "Aarav S.", headline: "Web developer", status: "published", consent_at: new Date().toISOString() }).select("status, consent_at").single();
    expect(r.error).toBeNull();
    expect(r.data).toEqual({ status: "private", consent_at: null });
    expect((await anon.rpc("public_portfolio", { p_slug: slug })).data).toBeNull();
  });

  it("refuses e-mail addresses and phone numbers in public text", async () => {
    expect((await student.from("portfolios").update({ about: "Mail me at aarav@gmail.com" }).eq("student_id", AARAV)).error?.message).toMatch(/e-mail addresses or phone/);
    expect((await student.from("portfolios").update({ about: "Call +91 98765 43210" }).eq("student_id", AARAV)).error?.message).toMatch(/phone/);
    expect((await student.from("portfolio_items").insert({ student_id: AARAV, title: "Ping 9876543210" })).error).not.toBeNull();
  });

  it("publishing needs the student's consent and an admin approval; staff cannot consent for them", async () => {
    expect((await student.from("portfolios").update({ status: "published" }).eq("student_id", AARAV).select("status").single()).data!.status).toBe("private");
    expect((await student.rpc("set_portfolio_visibility", { p_action: "request", p_consent: false })).error?.message).toMatch(/consent/);
    expect((await admin.rpc("review_portfolio", { p_student: AARAV, p_decision: "approve" })).error?.message).toMatch(/asked to publish/);
    expect((await admin.rpc("set_portfolio_visibility", { p_action: "request", p_consent: true })).error).not.toBeNull();
    expect((await trainer.rpc("review_portfolio", { p_student: AARAV, p_decision: "approve" })).error).not.toBeNull();
    expect((await student.rpc("set_portfolio_visibility", { p_action: "request", p_consent: true })).data).toBe("pending_review");
    expect((await anon.rpc("public_portfolio", { p_slug: slug })).data).toBeNull();
    expect((await admin.rpc("review_portfolio", { p_student: AARAV, p_decision: "approve" })).data).toBe("published");
  });

  it("the public page shows only safe fields and verified projects", async () => {
    const { data: sub } = await service.from("project_submissions").select("id").eq("student_id", AARAV).eq("status", "approved").limit(1).maybeSingle();
    const it1 = await student.from("portfolio_items").insert({ student_id: AARAV, title: "Portfolio site", link: "https://example.org/me", project_submission_id: sub?.id ?? null }).select("id").single();
    expect(it1.error).toBeNull();
    // adding an item sent it back to review
    expect((await anon.rpc("public_portfolio", { p_slug: slug })).data).toBeNull();
    await admin.rpc("review_portfolio", { p_student: AARAV, p_decision: "approve" });
    const { data } = await anon.rpc("public_portfolio", { p_slug: slug });
    expect(data.display_name).toBe("Aarav S.");
    expect(data.items[0]).toMatchObject({ title: "Portfolio site", verified: Boolean(sub) });
    const text = JSON.stringify(data);
    for (const secret of ["@example.com", "phone", "address", "date_of_birth", "student_code", "fee", "attendance", "resume"]) expect(text).not.toContain(secret);
    // someone else's submission cannot be linked
    const other = await service.from("project_submissions").select("id").neq("student_id", AARAV).limit(1).maybeSingle();
    if (other.data) expect((await student.from("portfolio_items").insert({ student_id: AARAV, title: "Not mine", project_submission_id: other.data.id })).error).not.toBeNull();
  });

  it("mentors of the student can read but not change; other students cannot read", async () => {
    expect((await trainer.from("portfolios").select("slug").eq("student_id", AARAV)).data).toHaveLength(1);
    expect((await trainer.from("portfolios").update({ headline: "x" }).eq("student_id", AARAV).select("slug")).data ?? []).toHaveLength(0);
    expect((await student2.from("portfolios").select("slug").eq("student_id", AARAV)).data).toHaveLength(0);
  });

  it("withdrawing consent makes it private at once; an admin can hide with a reason", async () => {
    expect((await student.rpc("set_portfolio_visibility", { p_action: "withdraw" })).data).toBe("private");
    expect((await anon.rpc("public_portfolio", { p_slug: slug })).data).toBeNull();
    expect((await admin.rpc("review_portfolio", { p_student: AARAV, p_decision: "hide" })).error?.message).toMatch(/reason/);
    expect((await admin.rpc("review_portfolio", { p_student: AARAV, p_decision: "hide", p_note: "Inappropriate link" })).data).toBe("hidden");
    expect((await student.rpc("set_portfolio_visibility", { p_action: "request", p_consent: true })).error?.message).toMatch(/hidden/);
  });
});
