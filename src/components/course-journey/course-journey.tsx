"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { ArrowRight, Check, Clock, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import { COURSE_LEVELS, formatCoursePrice, type CourseLevel } from "./data";

/**
 * Two-panel course picker: a navy "journey" list of levels on the left and a cream details
 * card on the right. Works as an ARIA tab list (arrow keys, Home and End move between levels).
 */
export function CourseJourney({
  courses = COURSE_LEVELS,
  exploreHref,
  className,
}: {
  courses?: CourseLevel[];
  exploreHref: string;
  className?: string;
}) {
  const [selected, setSelected] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const panel = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const course = courses[selected];
  if (!course) return null;

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = courses.length - 1;
    const next =
      e.key === "ArrowDown" || e.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : e.key === "ArrowUp" || e.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
      : e.key === "Home" ? 0
      : e.key === "End" ? last
      : null;
    if (next === null) return;
    e.preventDefault();
    setSelected(next);
    tabs.current[next]?.focus();
  }

  return (
    <div className={cn("grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-6", className)}>
      {/* Journey panel */}
      <div className="brand-gradient relative overflow-hidden rounded-3xl p-5 text-white shadow-[0_24px_48px_-24px_rgb(12_26_45/0.55)] sm:p-7">
        <div className="grid-pattern absolute inset-0 opacity-60" aria-hidden />
        <div className="relative">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gold-300">Your learning journey</p>
          <h2 className="mt-2 font-serif text-2xl font-semibold leading-tight sm:text-3xl">Choose where you begin</h2>
          <div
            role="tablist"
            aria-orientation="vertical"
            aria-label="Course levels"
            className="relative mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-1"
          >
            {/* Connecting line behind the numbered circles (single-column layouts only). */}
            <span
              aria-hidden
              className="absolute bottom-8 left-[2.125rem] top-8 w-px bg-gradient-to-b from-gold-300/60 via-white/15 to-gold-300/60 sm:hidden lg:block"
            />
            {courses.map((c, i) => {
              const active = i === selected;
              return (
                <button
                  key={c.id}
                  ref={(el) => { tabs.current[i] = el; }}
                  type="button"
                  role="tab"
                  id={`${baseId}-tab-${i}`}
                  aria-selected={active}
                  aria-controls={`${baseId}-panel`}
                  tabIndex={active ? 0 : -1}
                  onClick={() => {
                    setSelected(i);
                    // Stacked layout: the card sits below the list, so bring it into view.
                    const el = panel.current;
                    if (el && window.matchMedia("(max-width: 1023px)").matches && el.getBoundingClientRect().top > window.innerHeight * 0.6) {
                      el.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
                    }
                  }}
                  onKeyDown={(e) => onKeyDown(e, i)}
                  className={cn(
                    "group relative flex items-center gap-4 rounded-2xl border px-3.5 py-3 text-left transition-all duration-200",
                    active
                      ? "border-gold-300/50 bg-white/[0.09] shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]"
                      : "border-transparent hover:border-white/10 hover:bg-white/[0.05]",
                  )}
                >
                  <span
                    className={cn(
                      "relative grid size-10 shrink-0 place-items-center rounded-full border font-serif text-base font-semibold transition-colors",
                      active
                        ? "border-gold-300 bg-gold-300 text-brand-950"
                        : "border-white/25 bg-brand-900 text-white/80 group-hover:border-gold-300/60",
                    )}
                  >
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="min-w-0">
                    <span className={cn("block text-[0.6875rem] font-semibold uppercase tracking-[0.18em]", active ? "text-gold-300" : "text-brand-200/80")}>
                      {c.category}
                    </span>
                    <span className={cn("mt-0.5 block truncate font-semibold", active ? "text-white" : "text-white/85")}>{c.name}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Details card */}
      <div
        ref={panel}
        role="tabpanel"
        id={`${baseId}-panel`}
        aria-labelledby={`${baseId}-tab-${selected}`}
        className="relative flex scroll-mt-4 flex-col overflow-hidden rounded-3xl border border-gold-200/70 bg-cream p-6 shadow-[0_24px_48px_-28px_rgb(12_26_45/0.35)] sm:p-9"
      >
        <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-gold-400 via-gold-300 to-gold-400" />
        <div key={course.id} className="flex flex-1 flex-col motion-safe:animate-[course-in_300ms_ease-out]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-gold-300/70 bg-white/60 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-gold-700">
              <span className="size-1.5 rounded-full bg-gold-400" />
              Level {selected + 1} · {course.category}
            </span>
            <p className="text-right">
              <span className="block text-[0.6875rem] font-semibold uppercase tracking-[0.18em] text-muted">Course fee</span>
              <span className="font-serif text-2xl font-semibold text-brand-800">{formatCoursePrice(course.price)}</span>
            </p>
          </div>

          <h3 className="mt-6 font-serif text-3xl font-semibold leading-tight text-brand-950 sm:text-4xl">{course.name}</h3>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
            <span className="inline-flex items-center gap-1.5"><Clock className="size-4 text-gold-600" /> {course.durationWeeks} weeks</span>
            <span className="inline-flex items-center gap-1.5"><MapPin className="size-4 text-gold-600" /> {course.mode}</span>
          </div>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-ink/80">{course.description}</p>

          <div className="mt-6 h-px bg-gradient-to-r from-gold-300/80 via-gold-200/50 to-transparent" aria-hidden />
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {course.highlights.map((h) => (
              <li key={h} className="flex gap-3 text-sm leading-relaxed text-ink/85">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-brand-800 text-gold-300">
                  <Check className="size-3" strokeWidth={3} />
                </span>
                {h}
              </li>
            ))}
          </ul>

          <div className="mt-auto pt-8">
            <Link
              href={exploreHref}
              className="group inline-flex h-12 items-center gap-2 rounded-full bg-brand-800 px-6 text-sm font-semibold text-white shadow-[0_10px_24px_-12px_rgb(12_26_45/0.7)] transition-all hover:bg-brand-900 hover:shadow-[0_14px_28px_-12px_rgb(12_26_45/0.8)]"
            >
              Explore course
              <ArrowRight className="size-4 text-gold-300 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
