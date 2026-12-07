/** Pure helpers for the student LMS view (unit-tested). */

export type LessonLite = { id: string; title: string; position: number };
export type ModuleLite = { id: string; title: string; position: number; lessons: LessonLite[] };

export type CourseProgress = {
  total: number;
  done: number;
  percent: number;
  /** First lesson not yet completed, in module then lesson order. Null when all are done or none exist. */
  next: (LessonLite & { moduleTitle: string }) | null;
  /** Per-module completion. */
  modules: Record<string, { total: number; done: number; complete: boolean }>;
};

export function courseProgress(modules: ModuleLite[], completed: Iterable<string>): CourseProgress {
  const doneSet = new Set(completed);
  const ordered = [...modules].sort((a, b) => a.position - b.position);
  let total = 0, done = 0;
  let next: CourseProgress["next"] = null;
  const perModule: CourseProgress["modules"] = {};
  for (const m of ordered) {
    const lessons = [...m.lessons].sort((a, b) => a.position - b.position);
    let mDone = 0;
    for (const l of lessons) {
      total++;
      if (doneSet.has(l.id)) { done++; mDone++; }
      else if (!next) next = { ...l, moduleTitle: m.title };
    }
    perModule[m.id] = { total: lessons.length, done: mDone, complete: lessons.length > 0 && mDone === lessons.length };
  }
  return { total, done, percent: total ? Math.round((done * 100) / total) : 0, next, modules: perModule };
}

/** Turn a video link into an embeddable URL for YouTube / Vimeo / Google Drive; other links are opened in a new tab. */
export function embeddableVideo(url: string | null | undefined): string | null {
  if (!url) return null;
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^www\.|^m\./, "");
  const idOk = (id: string | null | undefined) => (id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null);
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const id = idOk(u.searchParams.get("v")) ?? idOk(u.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/)?.[1]);
    return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  }
  if (host === "youtu.be") {
    const id = idOk(u.pathname.slice(1).split("/")[0]);
    return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  }
  if (host === "vimeo.com") {
    const id = u.pathname.match(/^\/(\d{5,12})/)?.[1];
    return id ? `https://player.vimeo.com/video/${id}` : null;
  }
  if (host === "drive.google.com") {
    const id = u.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]{10,80})/)?.[1];
    return id ? `https://drive.google.com/file/d/${id}/preview` : null;
  }
  return null;
}
