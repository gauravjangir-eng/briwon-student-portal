import "server-only";
import type { CurrentUser } from "@/lib/auth";
import type { Supa } from "@/lib/queries";
import { batchOptions, courseOptions } from "@/lib/queries";

/** Courses, modules and batches a staff member may file library items under. */
export async function libraryOptions(supabase: Supa, user: CurrentUser) {
  const batches = await batchOptions(supabase, user);
  let courses = (await courseOptions(supabase, false)).map((c) => ({ id: c.id, label: `${c.code} · ${c.name}` }));
  if (user.role !== "admin") {
    const taught = new Set(batches.map((b) => b.course_id));
    courses = courses.filter((c) => taught.has(c.id));
  }
  const ids = courses.map((c) => c.id);
  const code = new Map(courses.map((c) => [c.id, c.label.split(" · ")[0]]));
  const { data: modules } = ids.length ? await supabase.from("modules").select("id, title, course_id, position").in("course_id", ids).order("position") : { data: [] };
  return {
    courses,
    modules: (modules ?? []).map((m) => ({ id: m.id, label: `${code.get(m.course_id)} · ${m.title}` })),
    batches: batches.filter((b) => ids.includes(b.course_id)).map((b) => ({ id: b.id, label: b.code })),
  };
}
