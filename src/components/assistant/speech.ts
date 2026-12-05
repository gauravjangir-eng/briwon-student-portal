"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Voice input and spoken answers for Briwon AI, using the browser's own speech services
 * (Web Speech API). No extra key or server is needed. Speech recognition works in Chrome,
 * Edge and Safari (desktop and Android/iOS); in other browsers the mic button is hidden.
 * Chrome sends the audio to its speech service to turn it into text.
 */

export type SpeechLang = "hi-IN" | "en-IN";

/** Send the question after this much silence once something was said. */
export const SEND_AFTER_PAUSE_MS = 2200;
/** Give up when nothing at all is said for this long. */
const NOTHING_SAID_MS = 15000;
/** Hard limit for one question. */
const MAX_SESSION_MS = 60000;

// Minimal types: SpeechRecognition is not in TypeScript's DOM library yet.
type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
type RecognitionError = { error: string };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: RecognitionError) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Readable message for a recognition error code. Returns null for errors that need no message. */
export function speechErrorMessage(code: string): string | null {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone access is blocked. Allow the microphone for this site in the browser's address bar, then try again.";
    case "audio-capture":
      return "No microphone was found. Check that one is connected.";
    case "network":
      return "Voice needs an internet connection. Check your connection and try again.";
    case "no-speech":
      return "I didn't hear anything. Tap the mic and speak again.";
    case "language-not-supported":
      return "This browser can't recognise that language. Switch the language button and try again.";
    case "aborted":
      return null;
    default:
      return "Voice input stopped. Please try again or type instead.";
  }
}

export function useSpeech(lang: SpeechLang, handlers: { onInterim: (text: string) => void; onFinal: (text: string) => void }) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const latest = useRef(handlers);
  latest.current = handlers;

  useEffect(() => { setSupported(recognitionCtor() !== null); }, []);
  useEffect(() => () => { if (session.current?.timer) clearTimeout(session.current.timer); session.current = null; rec.current?.abort(); }, []);

  // One listening session can span several recognition runs: browsers end a run after a short
  // pause (or ~8 s of silence), so it is restarted until the person has said something and then
  // paused for SEND_AFTER_PAUSE_MS, presses stop, or MAX_SESSION_MS passes.
  const session = useRef<{ text: string; interim: string; stopped: boolean; timer: ReturnType<typeof setTimeout> | null; startedAt: number; lastHeard: number } | null>(null);

  const finish = useCallback(() => {
    const s = session.current;
    if (!s) return;
    session.current = null;
    if (s.timer) clearTimeout(s.timer);
    const r = rec.current;
    rec.current = null;
    try { r?.stop(); } catch {}
    setListening(false);
    const text = `${s.text} ${s.interim}`.replace(/\s+/g, " ").trim();
    if (text) latest.current.onFinal(text);
  }, []);

  const run = useCallback(() => {
    const Ctor = recognitionCtor();
    const s = session.current;
    if (!Ctor || !s) return;
    const r = new Ctor();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;
    let committed = "";
    r.onresult = (e) => {
      const cur = session.current;
      if (!cur) return;
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]!;
        if (res.isFinal) committed += ` ${res[0].transcript}`;
        else interim += res[0].transcript;
      }
      cur.interim = `${committed} ${interim}`.trim();
      cur.lastHeard = Date.now();
      latest.current.onInterim(`${cur.text} ${cur.interim}`.replace(/\s+/g, " ").trim());
      // Send once the person pauses; any new word restarts the wait.
      if (cur.timer) clearTimeout(cur.timer);
      cur.timer = setTimeout(finish, SEND_AFTER_PAUSE_MS);
    };
    r.onerror = (e) => {
      // "no-speech" and "aborted" just end this run; onend restarts it.
      if (e.error === "no-speech" || e.error === "aborted") return;
      const cur = session.current;
      if (cur) cur.stopped = true;
      setError(speechErrorMessage(e.error));
    };
    r.onend = () => {
      const cur = session.current;
      if (!cur || rec.current !== r) return;
      cur.text = `${cur.text} ${cur.interim}`.trim();
      cur.interim = "";
      rec.current = null;
      const tooLong = Date.now() - cur.startedAt > MAX_SESSION_MS;
      const quietTooLong = !cur.text && Date.now() - cur.startedAt > NOTHING_SAID_MS;
      if (cur.stopped || tooLong || quietTooLong) {
        if (quietTooLong && !cur.stopped) setError(speechErrorMessage("no-speech"));
        finish();
      } else if (cur.text && Date.now() - cur.lastHeard >= SEND_AFTER_PAUSE_MS) finish();
      else run(); // the browser stopped early: keep listening
    };
    try {
      r.start();
      rec.current = r;
    } catch {
      setError("Voice input couldn't start. Please try again.");
      session.current = null;
      setListening(false);
    }
  }, [lang, finish]);

  const start = useCallback(() => {
    if (!recognitionCtor() || session.current) return;
    setError(null);
    const now = Date.now();
    session.current = { text: "", interim: "", stopped: false, timer: null, startedAt: now, lastHeard: now };
    setListening(true);
    run();
  }, [run]);

  /** Stop button: send what was heard so far. */
  const stop = useCallback(() => {
    const s = session.current;
    if (!s) return;
    s.stopped = true;
    finish();
  }, [finish]);

  return { supported, listening, error, start, stop };
}

// ---------------------------------------------------------------- speaking (text to speech)

/** Words that voices read wrongly, written the way they should be said. */
const SAY: [RegExp, string | ((m: string, ...g: string[]) => string)][] = [
  [/\bBriwon\b/gi, "Bri-won"],
  [/\bBRI-(\d{4})-(\d{3,5})\b/g, "B R I $1 $2"],
  [/\bBRI-M-(\d{4})-(\d{3,5})\b/g, "B R I M $1 $2"],
  [/\bGA4\b/g, "G A 4"], [/\bGTM\b/g, "G T M"], [/\bSEO\b/g, "S E O"], [/\bGEO\b/g, "G E O"], [/\bAEO\b/g, "A E O"],
  [/\bSEM\b/g, "S E M"], [/\bSMM\b/g, "S M M"], [/\bPPC\b/g, "P P C"], [/\bCTR\b/g, "C T R"], [/\bCPC\b/g, "C P C"], [/\bROI\b/g, "R O I"],
  [/\bAI\b/g, "A I"], [/\bID\b/g, "I D"], [/\bUPI\b/g, "U P I"], [/\bPDF\b/g, "P D F"], [/\bCSV\b/g, "C S V"], [/\bIST\b/g, "I S T"], [/\bPOS\b/g, "P O S"],
  [/\bWi-?Fi\b/gi, "Wi-Fi"], [/\be\.g\./gi, "for example"], [/\betc\./gi, "etcetera"], [/\bvs\.?\b/gi, "versus"],
  [/₹\s?([\d,]+(?:\.\d+)?)/g, "$1 rupees"], [/\bRs\.?\s?([\d,]+)/gi, "$1 rupees"],
  [/(\d),(?=\d)/g, "$1"],
  [/\b(\d{1,2}) (Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/g, (_m: string, d: string, mo: string) => `${Number(d)} ${MONTH[mo]}`],
  [/(\d+)\s?%/g, "$1 percent"], [/\s[–—]\s/g, ", "], [/·/g, ", "], [/\//g, " or "], [/&/g, " and "], [/\+(\d)/g, "plus $1"],
];
const MONTH: Record<string, string> = { Jan: "January", Feb: "February", Mar: "March", Apr: "April", Jun: "June", Jul: "July", Aug: "August", Sep: "September", Oct: "October", Nov: "November", Dec: "December" };

/** Plain text for reading aloud: Markdown, links, emoji and symbols removed; tricky words spelled out. */
export function toSpeakable(markdown: string) {
  let t = markdown
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_`#>]/g, "")
    .replace(/^\s*(?:[-•]|\d+[.)])\s+(.*)$/gm, "$1.")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}✓✗]/gu, "");
  for (const [re, to] of SAY) t = typeof to === "string" ? t.replace(re, to) : t.replace(re, to);
  return t.replace(/\.{2,}/g, ".").replace(/\s*\n+\s*/g, " ").replace(/\s+([.,!?])/g, "$1").replace(/\s+/g, " ").trim().slice(0, 1500);
}

/** Splits into sentences of at most ~220 characters; long single utterances get cut off in Chrome. */
export function speechChunks(text: string): string[] {
  const parts = text.match(/[^.!?।]+[.!?।]*/g) ?? [text];
  const out: string[] = [];
  let cur = "";
  for (const p of parts.map((x) => x.trim()).filter(Boolean)) {
    if ((cur + " " + p).length > 220 && cur) { out.push(cur); cur = p; } else cur = cur ? `${cur} ${p}` : p;
  }
  if (cur) out.push(cur);
  return out;
}

export type VoicePrefs = { voice: string | null; rate: number };
const PREFS_KEY = "briwon_ai_voice";
export function loadVoicePrefs(): VoicePrefs {
  try { const v = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") as Partial<VoicePrefs>; return { voice: typeof v.voice === "string" ? v.voice : null, rate: typeof v.rate === "number" ? Math.min(1.3, Math.max(0.7, v.rate)) : 0.95 }; }
  catch { return { voice: null, rate: 0.95 }; }
}
export function saveVoicePrefs(p: VoicePrefs) { try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch {} }

/**
 * Natural (neural) voices sound far better than the old robotic ones. Best first: Microsoft "Online
 * (Natural)" voices (Edge), Google voices (Chrome), then Apple's enhanced Indian voices (Safari / iPhone).
 * A soft female voice is preferred, like the sample the academy chose.
 */
const PREFERRED: Record<SpeechLang, RegExp[]> = {
  "hi-IN": [/Swara.*Natural/i, /Microsoft.*(Swara|Madhur).*Online/i, /Google हिन्दी|Google Hindi/i, /Lekha/i, /Kalpana/i, /hi[-_]IN/i],
  "en-IN": [/Neerja.*Natural/i, /Microsoft.*Neerja/i, /Google.*English.*India|Google UK English Female/i, /Veena|Isha|Rishi/i, /Heera/i, /en[-_]IN/i],
};
export function voicesFor(lang: SpeechLang): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  const all = window.speechSynthesis.getVoices();
  const base = lang.slice(0, 2);
  return all.filter((v) => v.lang.replace("_", "-").startsWith(base) || /hindi|हिन्दी|india/i.test(v.name));
}
export function bestVoice(lang: SpeechLang, preferredName?: string | null): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const all = window.speechSynthesis.getVoices();
  // The saved voice only when it speaks this language (an English voice reading Hindi sounds garbled).
  if (preferredName) { const v = all.find((x) => x.name === preferredName && x.lang.replace("_", "-").startsWith(lang.slice(0, 2))); if (v) return v; }
  for (const re of PREFERRED[lang]) { const v = all.find((x) => re.test(`${x.name} ${x.lang}`)); if (v) return v; }
  return voicesFor(lang)[0] ?? null;
}

/** Reads the text aloud. `onEnd` runs when it finishes (or at once when nothing can be spoken), for hands-free mode. */
export function speak(text: string, lang: SpeechLang, onEnd?: () => void) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) { onEnd?.(); return; }
  const t = toSpeakable(text);
  if (!t) { onEnd?.(); return; }
  const synth = window.speechSynthesis;
  synth.cancel();
  const prefs = loadVoicePrefs();
  // Answers in Devanagari are read by a Hindi voice; otherwise the chosen language's voice.
  const useLang: SpeechLang = /[ऀ-ॿ]/.test(t) ? "hi-IN" : lang;
  const voice = bestVoice(useLang, prefs.voice);
  const chunks = speechChunks(t);
  let done = false;
  const end = () => { if (!done) { done = true; onEnd?.(); } };
  chunks.forEach((c, i) => {
    const u = new SpeechSynthesisUtterance(c);
    u.lang = voice?.lang ?? useLang;
    if (voice) u.voice = voice;
    u.rate = prefs.rate;
    u.pitch = 1.05; // a touch brighter and friendlier
    u.volume = 1;
    if (i === chunks.length - 1) { u.onend = end; u.onerror = end; }
    synth.speak(u);
  });
}

export function stopSpeaking() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}
