"use client";
import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { bestVoice, loadVoicePrefs, saveVoicePrefs, speak, voicesFor, type SpeechLang, type VoicePrefs } from "./speech";

const SAMPLE: Record<SpeechLang, string> = {
  "hi-IN": "नमस्ते! मैं Briwon Academy की assistant हूँ। आज मैं आपकी क्या मदद कर सकती हूँ?",
  "en-IN": "Hello! I'm the Briwon Academy assistant. How can I help you today?",
};

/** Choose the voice and speed used for spoken answers. Saved in this browser. */
export function VoiceSettings({ lang, onClose }: { lang: SpeechLang; onClose: () => void }) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [prefs, setPrefs] = useState<VoicePrefs>({ voice: null, rate: 0.95 });

  useEffect(() => {
    setPrefs(loadVoicePrefs());
    if (!("speechSynthesis" in window)) return;
    const load = () => setVoices(voicesFor(lang));
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", load);
  }, [lang]);

  const current = bestVoice(lang, prefs.voice);
  const update = (p: VoicePrefs) => { setPrefs(p); saveVoicePrefs(p); };
  const natural = (v: SpeechSynthesisVoice) => /natural|online|google|enhanced|premium/i.test(v.name);

  return (
    <div className="mb-2 rounded-xl border border-line bg-canvas p-3 text-xs">
      <div className="mb-2 flex items-center justify-between">
        <p className="font-semibold text-ink">Voice for spoken answers ({lang === "hi-IN" ? "Hindi" : "English"})</p>
        <button type="button" onClick={onClose} className="text-muted hover:text-ink">Done</button>
      </div>
      {voices.length === 0 ? (
        <p className="text-muted">This browser has no {lang === "hi-IN" ? "Hindi" : "Indian English"} voice. Microsoft Edge has the most natural voices (Swara, Neerja).</p>
      ) : (
        <label className="block">
          <span className="sr-only">Voice</span>
          <select value={current?.name ?? ""} onChange={(e) => update({ ...prefs, voice: e.target.value })}
            className="h-8 w-full rounded-lg border border-line bg-white px-2 text-xs">
            {[...voices].sort((a, b) => Number(natural(b)) - Number(natural(a))).map((v) => (
              <option key={v.name} value={v.name}>{v.name}{natural(v) ? " ★" : ""}</option>
            ))}
          </select>
        </label>
      )}
      <div className="mt-2 flex items-center gap-2">
        <span className="text-muted">Speed</span>
        <input type="range" min={0.75} max={1.2} step={0.05} value={prefs.rate} onChange={(e) => update({ ...prefs, rate: Number(e.target.value) })} aria-label="Speaking speed" className="flex-1" />
        <button type="button" onClick={() => speak(SAMPLE[lang], lang)} className="inline-flex items-center gap-1 rounded-lg border border-line bg-white px-2 py-1 font-medium text-brand-700 hover:bg-brand-50"><Play className="size-3" aria-hidden /> Test</button>
      </div>
      <p className="mt-1.5 text-[10.5px] text-muted">★ = natural voice. Best sound: Microsoft Edge (Swara / Neerja Natural) or Chrome (Google हिन्दी).</p>
    </div>
  );
}
