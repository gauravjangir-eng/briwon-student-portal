"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, BookOpen, Check, Headphones, Loader2, Mic, MicOff, Minus, RotateCw, Sparkles, Square, Volume2, VolumeX, X } from "lucide-react";
import { isSafePortalLink } from "@/lib/ai/pages";
import { confirmLabel, proposalNote, type Proposal } from "@/lib/ai/proposals";
import { voiceDecision } from "@/lib/ai/voice";
import { checkIn } from "@/lib/actions/student";
import { runAssistantAction } from "@/lib/actions/assistant";
import { cn } from "@/lib/utils";
import { useSpeech, speak, stopSpeaking, type SpeechLang } from "./speech";
import { VoiceSettings } from "./voice-settings";

type CardState = { state: "pending" | "saving" | "saved" | "failed" | "cancelled"; result?: string };
type Msg = { role: "user" | "assistant"; content: string; error?: boolean; proposal?: Proposal; card?: CardState; voice?: boolean };

const ACTION_MARK = "\u0000ACTION";
const NAV_MARK = "\u0000NAV";

/** The text the model sees for a message: an action card becomes a short note of what happened to it. */
function forModel(m: Msg): string {
  if (!m.proposal) return m.content;
  const state = m.card?.state === "saved" ? "saved" : m.card?.state === "failed" ? "failed" : m.card?.state === "cancelled" ? "cancelled by the admin" : "waiting for the admin";
  return [m.content.trim(), proposalNote(m.proposal, state, m.card?.result)].filter(Boolean).join("\n\n");
}
type View = "closed" | "open" | "minimized";

const STORE_KEY = "briwon_ai_chat";

type Role = "admin" | "trainer" | "student";

const SUGGESTIONS: Record<Role, string[]> = {
  admin: [
    "Aaj ki report",
    "Aaj ki class me attendance lagao",
    "Sab pending leave approve karo",
    "Give 2 bonus points to a student",
    "Record a fee payment",
    "Post an announcement for all students",
    "Fees page kholo",
    "How do I add a new student?",
    "Explain my dashboard metrics.",
  ],
  trainer: [
    "Aaj ki report",
    "Aaj ki class me attendance lagao",
    "Pending leave dikhao aur approve karo",
    "Sessions page kholo",
    "How do I review assignments?",
    "What are the attendance rules?",
  ],
  student: [
    "Punch in",
    "Kal ki chhutti chahiye",
    "What is my attendance?",
    "Assignments page kholo",
    "What courses are available?",
    "How do I submit an assignment?",
    "How can I check my progress?",
    "What is SEO, GEO and AEO?",
    "How do I contact the Academy?",
  ],
};

const FOLLOW_UPS: Record<Role, string[]> = {
  admin: ["Aaj ki report", "What should I do next?"],
  trainer: ["Aaj ki report", "How do I mark attendance?"],
  student: ["What is my attendance?", "My progress"],
};

/** A first suggestion that fits the page the admin is on. */
function pageSuggestion(path: string, role: Role): string | null {
  if (role === "student") return path.startsWith("/student/assignments") ? "How do I submit an assignment?" : path.startsWith("/student/certificate") ? "What are the certificate eligibility rules?" : null;
  const map: [string, string][] = [
    ["/admin/fees", "How do I record a payment or a waiver?"],
    ["/admin/batches", "How do I generate the timetable for a batch?"],
    ["/academics/sessions", "How do I correct attendance that is already saved?"],
    ["/academics/assignments", "How do late submissions work?"],
    ["/admin/certificates", "Why is a student not eligible for a certificate?"],
    ["/admin/users", "How do I resend an invitation?"],
    ["/admin/points", "How do points reminders work?"],
    ["/admin/settings", "Which settings affect certificate eligibility?"],
    ["/admin/attendance", "How do I approve a leave request?"],
  ];
  return map.find(([p]) => path.startsWith(p))?.[1] ?? null;
}

export function BriwonAssistant({ firstName, role = "admin" }: { firstName: string; role?: Role }) {
  const path = usePathname();
  const [view, setView] = useState<View>("closed");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [serverSuggestions, setServerSuggestions] = useState<string[] | null>(null);
  const abort = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();
  const [lang, setLang] = useState<SpeechLang>("hi-IN");
  const [readAloud, setReadAloud] = useState(true);
  // Hands-free: after a spoken question, the answer is read aloud and the mic opens again by itself.
  const [handsFree, setHandsFree] = useState(false);
  const [showVoice, setShowVoice] = useState(false);
  const handsFreeRef = useRef(false);
  handsFreeRef.current = handsFree;
  const listenRef = useRef<() => void>(() => {});

  useEffect(() => {
    try {
      const l = localStorage.getItem("briwon_ai_lang");
      if (l === "hi-IN" || l === "en-IN") setLang(l);
      if (localStorage.getItem("briwon_ai_read_aloud") === "off") setReadAloud(false);
      if (localStorage.getItem("briwon_ai_hands_free") === "on") setHandsFree(true);
    } catch {}
  }, []);
  const changeLang = (l: SpeechLang) => { setLang(l); try { localStorage.setItem("briwon_ai_lang", l); } catch {} };
  const toggleReadAloud = () => {
    const next = !readAloud;
    setReadAloud(next);
    if (!next) stopSpeaking();
    try { localStorage.setItem("briwon_ai_read_aloud", next ? "on" : "off"); } catch {}
  };
  const toggleHandsFree = (on = !handsFree) => {
    setHandsFree(on);
    try { localStorage.setItem("briwon_ai_hands_free", on ? "on" : "off"); } catch {}
    if (on) { setReadAloud(true); stopSpeaking(); setTimeout(() => listenRef.current(), 100); }
  };

  /** Reads the answer to a spoken question aloud; in hands-free mode the mic then opens again. */
  const afterAnswer = useCallback((spoken: string, voice: boolean) => {
    if (!voice) return;
    const resume = () => { if (handsFreeRef.current) setTimeout(() => listenRef.current(), 300); };
    if (readAloud && spoken) speak(spoken, lang, resume);
    else resume();
  }, [readAloud, lang]);

  // Chat history lasts for this browser tab session only.
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORE_KEY);
      // A card that was saving when the page reloaded may or may not have saved: show it as failed so the admin checks.
      if (saved) setMessages((JSON.parse(saved) as Msg[]).map((m) => (m.card?.state === "saving" ? { ...m, card: { state: "failed", result: "The page reloaded while saving. Check the record before trying again." } } : m)));
    } catch {}
  }, []);
  useEffect(() => {
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify(messages.filter((m) => !m.error).slice(-40))); } catch {}
  }, [messages]);

  // Suggestions from the knowledge base (includes answers the admin added). Built-in ones are used until then.
  useEffect(() => {
    if (view !== "open" || serverSuggestions !== null) return;
    fetch("/api/assistant", { cache: "no-store" })
      .then(async (r) => {
        const d = (await r.json().catch(() => ({}))) as { suggestions?: unknown };
        setServerSuggestions(Array.isArray(d.suggestions) ? d.suggestions.filter((x): x is string => typeof x === "string").slice(0, 10) : []);
      })
      .catch(() => setServerSuggestions([]));
  }, [view, serverSuggestions]);

  useEffect(() => {
    if (view === "open") setTimeout(() => inputRef.current?.focus(), 50);
  }, [view]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, busy, view]);

  const send = useCallback(async (text: string, history?: Msg[], voice = false) => {
    const question = text.trim();
    if (!question || busy) return;
    stopSpeaking();
    const base = (history ?? messages).filter((m) => !m.error);
    const next: Msg[] = [...base, { role: "user", content: question, voice }];
    // "Stop / bas" turns hands-free off. "Haan / confirm" or "nahi / cancel" answers the card that is waiting.
    if (handsFreeRef.current && /^(stop|stop listening|bas|bas karo|band karo|ruk jao|chup|chup raho)[.!]?$/i.test(question)) {
      setMessages([...next, { role: "assistant", content: "Hands-free is off. Tap the headphones to turn it on again." }]);
      setInput("");
      toggleHandsFree(false);
      return;
    }
    const last = base.at(-1);
    const decision = last?.proposal && (last.card?.state === "pending" || last.card?.state === "failed") ? voiceDecision(question) : null;
    if (decision && last?.proposal) {
      setMessages(next);
      setInput("");
      const index = base.length - 1;
      if (decision === "cancel") { updateCard(index, { state: "cancelled" }); afterAnswer("Cancelled. Nothing was saved.", voice); }
      else void confirmCard(index, last.proposal, voice);
      return;
    }
    setMessages(next);
    setInput("");
    setBusy(true);
    const controller = new AbortController();
    abort.current = controller;
    let answer = "";
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.slice(-20).map((m) => ({ role: m.role, content: forModel(m) })).filter((m) => m.content.trim()), path }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
        throw new Error(data.message || "Briwon Assistant couldn't answer just now.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      setMessages([...next, { role: "assistant", content: "" }]);
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        answer += decoder.decode(value, { stream: true });
        if (answer.includes("\u0000ERROR")) throw new Error("The answer was interrupted.");
        setMessages([...next, { role: "assistant", content: answer.split(ACTION_MARK)[0]!.split(NAV_MARK)[0]! }]);
      }
      const [withNav, actionPart] = answer.split(ACTION_MARK);
      const [textPart, nav] = withNav!.split(NAV_MARK);
      let proposal: Proposal | undefined;
      if (actionPart) { try { proposal = JSON.parse(actionPart) as Proposal; } catch { throw new Error("Briwon AI's action card could not be read. Please try again."); } }
      if (!textPart!.trim() && !proposal) throw new Error("Briwon AI returned an empty answer.");
      setMessages([...next, { role: "assistant", content: textPart!, ...(proposal ? { proposal, card: { state: "pending" as const } } : {}) }]);
      // "Fees page kholo": open the page. In hands-free mode the panel stays open so the conversation goes on.
      if (nav && isSafePortalLink(nav)) { router.push(nav); if (!handsFreeRef.current) setView("minimized"); }
      afterAnswer(proposal ? `${textPart} Say haan to confirm, or nahi to cancel.` : textPart!, voice);
    } catch (e) {
      if ((e as Error).name === "AbortError") {
        setMessages(answer.trim() ? [...next, { role: "assistant", content: answer + " …" }] : next);
      } else {
        const partial = answer.replace("\u0000ERROR", "").split(ACTION_MARK)[0]!.trim();
        setMessages([...next, ...(partial ? [{ role: "assistant" as const, content: partial }] : []), { role: "assistant", content: (e as Error).message || "Something went wrong.", error: true }]);
      }
    } finally {
      setBusy(false);
      abort.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- confirmCard and toggleHandsFree only use refs and setters
  }, [busy, messages, path, afterAnswer, router]);

  const updateCard = (index: number, card: CardState) =>
    setMessages((prev) => prev.map((m, i) => (i === index ? { ...m, card } : m)));

  async function confirmCard(index: number, proposal?: Proposal, voice = false) {
    const m = messages[index];
    const p = proposal ?? m?.proposal;
    if (!p) return;
    if (!proposal && m?.card?.state !== "pending" && m?.card?.state !== "failed") return;
    updateCard(index, { state: "saving" });
    try {
      const res = p.kind === "punch_in" ? await punchIn(p.input) : await runAssistantAction(p.kind, p.input, p.key);
      // A new student's login (username + temporary password) is shown on the card only, never spoken.
      const login = res.ok ? (res.data?.access as { username?: string; password?: string } | undefined) : undefined;
      const shown = login?.password ? `${res.message ?? ""} Password: ${login.password} (send it to the student; they set their own at first sign-in).` : res.message;
      updateCard(index, res.ok ? { state: "saved", result: shown } : { state: "failed", result: res.message ?? "Could not save." });
      if (res.ok) router.refresh();
      afterAnswer(res.ok ? `Done. ${res.message ?? ""}` : `It did not save. ${res.message ?? ""}`, voice);
    } catch (e) {
      const msg = e instanceof Error && e.message.startsWith("Location") ? e.message : "Could not reach the portal. Check your connection and try again.";
      updateCard(index, { state: "failed", result: msg });
      afterAnswer(msg, voice);
    }
  }

  const speech = useSpeech(lang, {
    onInterim: (t) => setInput(t),
    onFinal: (t) => { setInput(""); void send(t, undefined, true); },
  });
  listenRef.current = () => { if (!speech.listening) { stopSpeaking(); speech.start(); } };

  const retry = () => {
    const clean = messages.filter((m) => !m.error);
    const lastUser = [...clean].reverse().find((m) => m.role === "user");
    if (!lastUser) return;
    const idx = clean.lastIndexOf(lastUser);
    void send(lastUser.content, clean.slice(0, idx));
  };

  const closeAndClear = () => {
    abort.current?.abort();
    speech.stop();
    stopSpeaking();
    setMessages([]);
    try { sessionStorage.removeItem(STORE_KEY); } catch {}
    setView("closed");
  };

  if (view === "closed") {
    return (
      <button type="button" onClick={() => setView("open")}
        aria-label="Ask Briwon AI — free inbuilt academy assistant"
        className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-40 lg:bottom-5 lg:right-5 inline-flex h-12 items-center gap-2 rounded-full bg-brand-800 px-3.5 sm:pl-4 sm:pr-5 text-sm font-semibold text-white shadow-lg shadow-brand-900/25 ring-1 ring-white/10 transition hover:bg-brand-700 focus-visible:outline-brand-400">
        <Sparkles className="size-5 text-brand-300 sm:size-[18px]" aria-hidden /> <span className="hidden sm:inline">Ask Briwon AI</span>
      </button>
    );
  }

  if (view === "minimized") {
    return (
      <button type="button" onClick={() => setView("open")} aria-label="Open Briwon AI chat"
        className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-40 lg:bottom-5 lg:right-5 flex w-72 max-w-[calc(100vw-2.5rem)] items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3 text-left shadow-xl hover:border-brand-200">
        <span className="grid size-8 place-items-center rounded-lg bg-brand-800 text-white"><Sparkles className="size-4" aria-hidden /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">Briwon Academy Assistant</span>
          <span className="block truncate text-xs text-muted">{speech.listening ? "Listening… speak now" : busy ? "Writing an answer…" : messages.length ? `${messages.filter((m) => m.role === "user").length} question(s) in this chat` : "Ready to help"}</span>
        </span>
        {busy && <TypingDots />}
        {speech.listening && <span className="size-2.5 animate-pulse rounded-full bg-red-500" aria-hidden />}
      </button>
    );
  }

  const fresh = messages.length === 0;
  const contextual = pageSuggestion(path, role);
  const base = role === "admin" ? SUGGESTIONS.admin : [...new Set([...SUGGESTIONS[role], ...(serverSuggestions ?? [])])].slice(0, 9);
  const suggestions = contextual ? [contextual, ...base.filter((x) => x !== contextual)] : base;
  const lastIsError = messages.at(-1)?.error;

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label="Briwon Academy Assistant"
      onKeyDown={(e) => { if (e.key === "Escape") setView("minimized"); }}
      className="fixed inset-0 z-50 flex flex-col bg-white sm:inset-auto sm:bottom-5 sm:right-5 sm:h-[min(680px,calc(100dvh-2.5rem))] sm:w-[420px] sm:overflow-hidden sm:rounded-2xl sm:border sm:border-line sm:shadow-2xl"
    >
      <header className="flex items-center gap-3 border-b border-line bg-brand-900 px-4 py-3 text-white">
        <span className="grid size-9 place-items-center rounded-xl bg-white/10"><Sparkles className="size-[18px] text-brand-300" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Briwon Academy Assistant</p>
          <p className="text-[11px] text-brand-200">{handsFree ? "Hands-free on · just speak" : "Free · type or speak · you confirm every change"}</p>
        </div>
        {speech.supported && <button type="button" onClick={() => toggleHandsFree()} aria-pressed={handsFree} aria-label={handsFree ? "Turn hands-free voice off" : "Turn hands-free voice on"} title={handsFree ? "Hands-free on: answers are spoken and the mic opens again" : "Hands-free: talk without tapping"} className={cn("rounded-lg p-1.5 hover:bg-white/10", handsFree ? "bg-white/15 text-white" : "text-brand-100 hover:text-white")}><Headphones className="size-[18px]" /></button>}
        <button type="button" onClick={toggleReadAloud} aria-pressed={readAloud} aria-label={readAloud ? "Stop reading answers aloud" : "Read answers to voice questions aloud"} title={readAloud ? "Answers to voice questions are read aloud" : "Answers are not read aloud"} className="rounded-lg p-1.5 text-brand-100 hover:bg-white/10 hover:text-white">{readAloud ? <Volume2 className="size-[18px]" /> : <VolumeX className="size-[18px]" />}</button>
        <button type="button" onClick={() => setView("minimized")} aria-label="Minimize chat" title="Minimize (keeps the chat)" className="rounded-lg p-1.5 text-brand-100 hover:bg-white/10 hover:text-white"><Minus className="size-[18px]" /></button>
        <button type="button" onClick={closeAndClear} aria-label="Close and clear chat" title="Close and clear the chat" className="rounded-lg p-1.5 text-brand-100 hover:bg-white/10 hover:text-white"><X className="size-[18px]" /></button>
      </header>

      <div ref={listRef} className="flex-1 space-y-4 overflow-y-auto bg-canvas px-4 py-4" aria-live="polite" aria-busy={busy}>
        <Bubble role="assistant">
          {role === "admin" ? (
            <p>Hi{firstName ? ` ${firstName}` : ""}! I&apos;m the Briwon Academy Assistant. Tell me what to do by typing or with the mic (Hindi or English): mark attendance, award points, record a fee payment, approve leave, post announcements, admit students, give you <strong>today&apos;s report</strong>, or open any page. I show a card first, and you confirm by pressing <strong>Confirm &amp; save</strong> or just saying <strong>&quot;haan&quot;</strong>. Tap <Headphones className="inline size-3.5" aria-label="headphones" /> for hands-free.</p>
          ) : role === "trainer" ? (
            <p>Hi{firstName ? ` ${firstName}` : ""}! I&apos;m the Briwon Academy Assistant. Tell me what to do, typing or with the mic (Hindi or English): mark attendance for your batch, give bonus points, approve or reject leave, post a batch announcement, <strong>aaj ki report</strong>, or open any page. Confirm a card by pressing it or saying <strong>&quot;haan&quot;</strong>.</p>
          ) : (
            <p>Hi{firstName ? ` ${firstName}` : ""}! I&apos;m the Briwon Academy Assistant. Say <strong>&quot;punch in&quot;</strong>, <strong>&quot;kal ki chhutti chahiye…&quot;</strong> or <strong>&quot;fees page kholo&quot;</strong>, or ask about your attendance, marks, fees and certificate. Type, or use the mic in Hindi or English.</p>
          )}
        </Bubble>

        <p className="flex items-center gap-1.5 text-[11px] text-muted"><BookOpen className="size-3.5" aria-hidden /> Answers come from Briwon Academy&apos;s own knowledge base. If something isn&apos;t there yet, I&apos;ll say so.</p>

        {fresh && (
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted">Suggested questions</p>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button key={s} type="button" onClick={() => void send(s)} disabled={busy}
                  className="rounded-full border border-brand-200 bg-white px-3 py-1.5 text-left text-xs font-medium text-brand-700 hover:border-brand-400 hover:bg-brand-50 disabled:opacity-50">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          m.error ? (
            <div key={i} role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800">
              <p>{m.content}</p>
              {i === messages.length - 1 && (
                <button type="button" onClick={retry} disabled={busy} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100">
                  <RotateCw className="size-3.5" aria-hidden /> Retry
                </button>
              )}
            </div>
          ) : (
            <div key={i} className="space-y-2">
              {(m.content || !m.proposal) && <Bubble role={m.role}>{m.role === "assistant" ? (m.content ? <Markdown text={m.content} onNavigate={() => setView("minimized")} /> : <TypingDots />) : <p className="whitespace-pre-wrap">{m.voice && <Mic className="mr-1 inline size-3.5 opacity-70" aria-label="Spoken" />}{m.content}</p>}</Bubble>}
              {m.proposal && <ActionCard proposal={m.proposal} card={m.card ?? { state: "pending" }} onConfirm={() => void confirmCard(i)} onCancel={() => updateCard(i, { state: "cancelled" })} />}
            </div>
          )
        ))}
        {busy && messages.at(-1)?.role === "user" && <Bubble role="assistant"><TypingDots /></Bubble>}
        {!fresh && !busy && !lastIsError && (
          <div className="flex flex-wrap gap-2 pt-1">
            {FOLLOW_UPS[role].map((s) => (
              <button key={s} type="button" onClick={() => void send(s)} className="rounded-full border border-line bg-white px-3 py-1 text-xs text-muted hover:border-brand-300 hover:text-brand-700">{s}</button>
            ))}
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); void send(input); }}
        className="border-t border-line bg-white p-3"
      >
        {speech.listening && (
          <p role="status" className="mb-2 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700">
            <span className="size-2 animate-pulse rounded-full bg-red-500" aria-hidden /> Listening ({lang === "hi-IN" ? "Hindi" : "English"})… speak now, it sends when you pause.
          </p>
        )}
        {showVoice && <VoiceSettings lang={lang} onClose={() => setShowVoice(false)} />}
        {speech.error && !speech.listening && <p role="alert" className="mb-2 rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-900">{speech.error}</p>}
        <div className="flex items-end gap-2 rounded-xl border border-line bg-white px-3 py-2 focus-within:border-brand-400 focus-within:ring-3 focus-within:ring-brand-100">
          <label htmlFor="briwon-ai-input" className="sr-only">Ask a question</label>
          <textarea
            id="briwon-ai-input"
            ref={inputRef}
            rows={1}
            value={input}
            maxLength={2000}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(input); } }}
            placeholder={speech.supported ? "Type, or tap the mic and speak…" : role === "admin" ? "Ask a question or give a task…" : "Ask a question…"}
            className="max-h-32 min-h-[24px] flex-1 resize-none bg-transparent py-1 text-sm outline-none placeholder:text-slate-400 disabled:cursor-not-allowed"
          />
          {speech.supported && !busy && (
            <>
              <button type="button" onClick={() => changeLang(lang === "hi-IN" ? "en-IN" : "hi-IN")} disabled={speech.listening}
                aria-label={`Voice language: ${lang === "hi-IN" ? "Hindi" : "English"}. Click to switch.`} title="Voice language"
                className="h-8 shrink-0 rounded-lg border border-line px-1.5 text-[11px] font-semibold text-muted hover:border-brand-300 hover:text-brand-700 disabled:opacity-50">
                {lang === "hi-IN" ? "हिं" : "EN"}
              </button>
              <button type="button" onClick={() => (speech.listening ? speech.stop() : (stopSpeaking(), speech.start()))}
                aria-pressed={speech.listening} aria-label={speech.listening ? "Stop listening" : "Speak a question or task"}
                className={cn("grid size-8 shrink-0 place-items-center rounded-lg disabled:opacity-50", speech.listening ? "bg-red-600 text-white hover:bg-red-700" : "bg-slate-100 text-ink hover:bg-slate-200")}>
                {speech.listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
              </button>
            </>
          )}
          {busy ? (
            <button type="button" onClick={() => abort.current?.abort()} aria-label="Stop answer" className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-ink hover:bg-slate-200"><Square className="size-3.5 fill-current" /></button>
          ) : (
            <button type="submit" aria-label="Send question" disabled={!input.trim()} className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-700 text-white hover:bg-brand-800 disabled:bg-slate-200 disabled:text-slate-400"><ArrowUp className="size-4" /></button>
          )}
        </div>
        <p className="mt-1.5 text-center text-[10.5px] text-muted">Don&apos;t share passwords. Check every card before you confirm. · <button type="button" onClick={() => setShowVoice((v) => !v)} className="font-medium text-brand-700 underline-offset-2 hover:underline">Voice settings</button></p>
      </form>
    </section>
  );
}

function ActionCard({ proposal, card, onConfirm, onCancel }: { proposal: Proposal; card: CardState; onConfirm: () => void; onCancel: () => void }) {
  const done = card.state === "saved" || card.state === "cancelled";
  return (
    <div className={cn("ml-0 max-w-[92%] rounded-2xl border bg-white p-3.5 text-sm shadow-sm",
      card.state === "saved" ? "border-green-200" : card.state === "failed" ? "border-red-200" : card.state === "cancelled" ? "border-line opacity-70" : "border-brand-300")}>
      <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand-700">
        <Sparkles className="size-3.5" aria-hidden /> {proposal.title}
      </p>
      <dl className="space-y-1.5">
        {proposal.rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[7.5rem_1fr] gap-2">
            <dt className="text-xs text-muted">{r.label}</dt>
            <dd className="whitespace-pre-wrap break-words text-[13px] text-ink">{r.value}</dd>
          </div>
        ))}
      </dl>
      {card.result && (
        <p role={card.state === "failed" ? "alert" : "status"} className={cn("mt-3 rounded-lg px-2.5 py-1.5 text-xs", card.state === "saved" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800")}>{card.result}</p>
      )}
      {card.state === "cancelled" && <p className="mt-3 text-xs text-muted">Cancelled. Nothing was saved.</p>}
      {!done && (
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={onConfirm} disabled={card.state === "saving"}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800 disabled:opacity-60">
            {card.state === "saving" ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Check className="size-3.5" aria-hidden />}
            {card.state === "saving" ? "Saving…" : card.state === "failed" ? "Try again" : confirmLabel(proposal.kind)}
          </button>
          <button type="button" onClick={onCancel} disabled={card.state === "saving"} className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-muted hover:text-ink disabled:opacity-60">Cancel</button>
        </div>
      )}
    </div>
  );
}

function Bubble({ role, children }: { role: "user" | "assistant"; children: React.ReactNode }) {
  return (
    <div className={cn("flex", role === "user" ? "justify-end" : "justify-start")}>
      <div className={cn(
        "max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
        role === "user" ? "rounded-br-md bg-brand-700 text-white" : "rounded-bl-md border border-line bg-white text-ink shadow-sm",
      )}>{children}</div>
    </div>
  );
}

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 py-1" role="status" aria-label="Briwon AI is typing">
      {[0, 150, 300].map((d) => <span key={d} className="size-1.5 animate-bounce rounded-full bg-brand-400" style={{ animationDelay: `${d}ms` }} />)}
    </span>
  );
}

/** Minimal, safe Markdown: paragraphs, lists, **bold**, `code` and links to portal pages only. */
function Markdown({ text, onNavigate }: { text: string; onNavigate: () => void }) {
  const blocks: React.ReactNode[] = [];
  const lines = text.replace(/\r/g, "").split("\n");
  let list: { ordered: boolean; items: string[] } | null = null;
  let para: string[] = [];
  const flushPara = () => { if (para.length) { blocks.push(<p key={blocks.length}>{inline(para.join(" "), onNavigate)}</p>); para = []; } };
  const flushList = () => {
    if (!list) return;
    const Tag = list.ordered ? "ol" : "ul";
    blocks.push(<Tag key={blocks.length} className={cn("space-y-1 pl-5", list.ordered ? "list-decimal" : "list-disc")}>{list.items.map((it, i) => <li key={i}>{inline(it, onNavigate)}</li>)}</Tag>);
    list = null;
  };
  for (const raw of lines) {
    const line = raw.trim();
    const ordered = line.match(/^\d+[.)]\s+(.*)$/);
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    if (ordered || bullet) {
      flushPara();
      const isOrdered = Boolean(ordered);
      if (list && list.ordered !== isOrdered) flushList();
      list ??= { ordered: isOrdered, items: [] };
      list.items.push((ordered ?? bullet)![1]!);
    } else if (!line) {
      flushPara(); flushList();
    } else {
      flushList();
      para.push(line.replace(/^#{1,6}\s+/, ""));
    }
  }
  flushPara(); flushList();
  return <div className="space-y-2">{blocks}</div>;
}

function inline(text: string, onNavigate: () => void): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<strong key={out.length} className="font-semibold">{m[1]}</strong>);
    else if (m[2]) out.push(<code key={out.length} className="rounded bg-slate-100 px-1 font-mono text-[12px]">{m[2]}</code>);
    else if (m[3] && m[4]) {
      out.push(isSafePortalLink(m[4])
        ? <Link key={out.length} href={m[4]} onClick={onNavigate} className="font-medium text-brand-600 underline decoration-brand-200 underline-offset-2 hover:decoration-brand-500">{m[3]}</Link>
        : <span key={out.length}>{m[3]}</span>);
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** PUNCH IN from the chat: the same check-in as the dashboard card (location read once, only if the academy needs it). */
async function punchIn(input: Record<string, unknown>) {
  const sessionId = String(input.session_id);
  if (!input.needs_location) return checkIn(sessionId, null, "assistant");
  if (!("geolocation" in navigator)) throw new Error("Location is not supported in this browser. Use the PUNCH IN card on your Dashboard.");
  const coords = await new Promise<{ lat: number; lng: number; accuracy: number }>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      (err) => reject(new Error(err.code === err.PERMISSION_DENIED ? "Location permission was denied. Allow location for this site, then try again." : "Location could not be read. Move to an open area and try again.")),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  });
  return checkIn(sessionId, coords, "assistant");
}
