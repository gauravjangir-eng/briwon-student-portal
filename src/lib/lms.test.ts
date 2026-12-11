import { describe, expect, it } from "vitest";
import { courseProgress, embeddableVideo } from "./lms";

const mods = [
  { id: "m2", title: "Two", position: 2, lessons: [{ id: "c", title: "C", position: 1 }] },
  { id: "m1", title: "One", position: 1, lessons: [{ id: "b", title: "B", position: 2 }, { id: "a", title: "A", position: 1 }] },
  { id: "m3", title: "Empty", position: 3, lessons: [] },
];

describe("courseProgress", () => {
  it("counts lessons and picks the first unfinished one in order", () => {
    const p = courseProgress(mods, ["a"]);
    expect(p).toMatchObject({ total: 3, done: 1, percent: 33 });
    expect(p.next).toMatchObject({ id: "b", moduleTitle: "One" });
    expect(p.modules.m1).toEqual({ total: 2, done: 1, complete: false });
    expect(p.modules.m3).toEqual({ total: 0, done: 0, complete: false });
  });
  it("ignores ticks for lessons that are not in the course", () => {
    expect(courseProgress(mods, ["zzz"]).done).toBe(0);
  });
  it("is 100% with no next lesson when all are done", () => {
    const p = courseProgress(mods, ["a", "b", "c"]);
    expect(p.percent).toBe(100);
    expect(p.next).toBeNull();
    expect(p.modules.m2!.complete).toBe(true);
  });
  it("handles a course without lessons", () => {
    expect(courseProgress([], [])).toMatchObject({ total: 0, done: 0, percent: 0, next: null });
  });
});

describe("embeddableVideo", () => {
  it("embeds YouTube, Vimeo and Drive links", () => {
    expect(embeddableVideo("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(embeddableVideo("https://youtu.be/dQw4w9WgXcQ?t=3")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(embeddableVideo("https://youtube.com/shorts/dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(embeddableVideo("https://vimeo.com/123456789")).toBe("https://player.vimeo.com/video/123456789");
    expect(embeddableVideo("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view")).toBe("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/preview");
  });
  it("refuses anything else", () => {
    expect(embeddableVideo("http://youtube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(embeddableVideo("https://example.com/v.mp4")).toBeNull();
    expect(embeddableVideo("javascript:alert(1)")).toBeNull();
    expect(embeddableVideo("https://youtube.com/watch?v=<script>")).toBeNull();
    expect(embeddableVideo(null)).toBeNull();
  });
});
