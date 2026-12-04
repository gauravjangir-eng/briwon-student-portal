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

/** Plain text for reading aloud: Markdown marks and links removed. */
export function toSpeakable(markdown: string) {
  return markdown
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`#>]/g, "")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1200);
}

/** Reads the text aloud. `onEnd` runs when it finishes (or at once when nothing can be spoken), for hands-free mode. */
export function speak(text: string, lang: SpeechLang, onEnd?: () => void) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) { onEnd?.(); return; }
  const t = toSpeakable(text);
  if (!t) { onEnd?.(); return; }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(t);
  if (onEnd) { let done = false; const end = () => { if (!done) { done = true; onEnd(); } }; u.onend = end; u.onerror = end; }
  // Answers come back in the admin's language; Hindi voices also read Hinglish and English words well.
  u.lang = /[ऀ-ॿ]/.test(t) ? "hi-IN" : lang;
  window.speechSynthesis.speak(u);
}

export function stopSpeaking() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}
