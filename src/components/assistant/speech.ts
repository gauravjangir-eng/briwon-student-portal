"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Voice input and spoken answers for Briwon AI, using the browser's own speech services
 * (Web Speech API). No extra key or server is needed. Speech recognition works in Chrome,
 * Edge and Safari (desktop and Android/iOS); in other browsers the mic button is hidden.
 * Chrome sends the audio to its speech service to turn it into text.
 */

export type SpeechLang = "hi-IN" | "en-IN";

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
  useEffect(() => () => rec.current?.abort(), []);

  const start = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor || rec.current) return;
    const r = new Ctor();
    r.lang = lang;
    r.continuous = false; // stops by itself after a pause, then the text is sent
    r.interimResults = true;
    r.maxAlternatives = 1;
    let finalText = "";
    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]!;
        if (res.isFinal) finalText += res[0].transcript;
        else interim += res[0].transcript;
      }
      latest.current.onInterim(`${finalText}${interim}`.trim());
    };
    r.onerror = (e) => setError(speechErrorMessage(e.error));
    r.onend = () => {
      rec.current = null;
      setListening(false);
      const text = finalText.trim();
      if (text) latest.current.onFinal(text);
    };
    setError(null);
    try {
      r.start();
      rec.current = r;
      setListening(true);
    } catch {
      setError("Voice input couldn't start. Please try again.");
    }
  }, [lang]);

  const stop = useCallback(() => { rec.current?.stop(); }, []);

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
