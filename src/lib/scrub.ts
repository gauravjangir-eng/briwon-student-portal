/** Removes things that look like secrets or personal data from a log message (same rules as public.scrub_text). */
export function scrubText(input: string) {
  return input
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]")
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g, "[token]")
    .replace(/\bsb_(secret|publishable)_[A-Za-z0-9_-]+/g, "[key]")
    .replace(/(sb_secret|sb_publishable|sk|pk|api[_-]?key|password|passwd|secret|token)[=:\s"]+[^\s",}]+/gi, "$1=[hidden]")
    .replace(/\+?\d[\d\s-]{8,}\d/g, "[number]")
    .slice(0, 1000);
}
