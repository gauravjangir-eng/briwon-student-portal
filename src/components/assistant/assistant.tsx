"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, Check, KeyRound, Loader2, Mic, MicOff, Minus, RotateCw, Sparkles, Square, Volume2, VolumeX, X } from "lucide-react";
import { isSafePortalLink } from "@/lib/ai/pages";
import { proposalNote, type Proposal } from "@/lib/ai/proposals";
import { runAssistantAction } from "@/lib/actions/assistant";
import { cn } from "@/lib/utils";
import { useSpeech, speak, stopSpeaking, type SpeechLang } from "./speech";

type CardState = { state: "pending" | "saving" | "saved" | "failed" | "cancelled"; result?: string };
type Msg = { role: "user" | "assistant"; content: string; error?: boolean; proposal?: Proposal; card?: CardState; voice?: boolean };

const ACTION_MARK = "\u0000ACTION";

/** The text the model sees for a message: an action card becomes a short note of what happened to it. */
function forModel(m: Msg): string {
  if (!m.proposal) return m.content;
  const state = m.card?.state === "saved" ? "saved" : m.card?.state === "failed" ? "failed" : m.card?.state === "cancelled" ? "cancelled by the admin" : "waiting for the admin";
  return [m.content.trim(), proposalNote(m.proposal, state, m.card?.result)].filter(Boolean).join("\n\n");
}
type View = "closed" | "open" | "minimized";

/** What the server says about Briwon AI (see /api/assistant GET). Codes only, never the key. */
type Health = {
  status: string;
  message: string;
  httpStatus?: number;
  deployment?: { environment: string; commit: string | null };
};
// These need a fix in Vercel or the Claude Console, so questions can't work until then.
const BLOCKING = new Set(["missing_key", "invalid_key", "no_credit", "model_unavailable"]);

const STORE_KEY = "briwon_ai_chat";

const SUGGESTIONS = [
  "Aaj ki class me attendance lagao",
  "Give 10 bonus points to a student",
  "Post an announcement for all students",
  "How do I add a new student?",
  "How do I create a batch?",
  "How do I assign a trainer?",
  "How do I mark attendance?",
  "How do I review assignments?",
  "How do I calculate certificate eligibility?",
  "How do I manage fees?",
  "Explain my dashboard metrics.",
  "What should I do next?",
];

/** A first suggestion that fits the page the admin is on. */
function pageSuggestion(path: string): string | null {
  const map: [string, string][] = [
    ["/admin/fees", "How do I record a payment or a waiver?"],
    ["/admin/batches", "How do I generate the timetable for a batch?"],
    ["/academics/sessions", "How do I correct attendance that is already saved?"],
    ["/academics/assignments", "How do late submissions work?"],
    ["/admin/certificates", "Why is a student not eligible for a certificate?"],
    ["/admin/users", "How do I resend an invitation?"],
    ["/admin/leads", "How do I turn an enquiry into a student?"],
    ["/admin/settings", "Which settings affect certificate eligibility?"],
    ["/admin/attendance", "How do I approve a leave request?"],
  ];
  return map.find(([p]) => path.startsWith(p))?.[1] ?? null;
}

export function BriwonAssistant({ firstName }: { firstName: string }) {
  const path = usePathname();
  const [view, setView] = useState<View>("closed");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [health, setHealth] = useState<Health | null>(null);
  const forceRecheck = useRef(false);
  const configured = health === null ? null : !BLOCKING.has(health.status);
  const abort = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();
  const [lang, setLang] = useState<SpeechLang>("hi-IN");
  const [readAloud, setReadAloud] = useState(true);

  useEffect(() => {
    try {
      const l = localStorage.getItem("briwon_ai_lang");
      if (l === "hi-IN" || l === "en-IN") setLang(l);
      if (localStorage.getItem("briwon_ai_read_aloud") === "off") setReadAloud(false);
    } catch {}
  }, []);
  const changeLang = (l: SpeechLang) => { setLang(l); try { localStorage.setItem("briwon_ai_lang", l); } catch {} };
  const toggleReadAloud = () => {
    const next = !readAloud;
    setReadAloud(next);
    if (!next) stopSpeaking();
    try { localStorage.setItem("briwon_ai_read_aloud", next ? "on" : "off"); } catch {}
  };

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

  useEffect(() => {
    if (view !== "open" || health !== null) return;
    const url = forceRecheck.current ? "/api/assistant?refresh=1" : "/api/assistant";
    forceRecheck.current = false;
    fetch(url, { cache: "no-store" })
      .then(async (r) => {
        const d = (await r.json().catch(() => ({}))) as Partial<Health> & { code?: string };
        // Only the server's own status decides "needs a key". A sign-in or server error is shown as that.
        if (r.ok && typeof d.status === "string") setHealth({ status: d.status, message: d.message ?? "", deployment: d.deployment });
        else setHealth({ status: "check_failed", httpStatus: r.status, message: d.message || "Couldn't check whether Briwon AI is set up." });
      })
      .catch(() => setHealth({ status: "check_failed", message: "Couldn't reach the portal to check Briwon AI. Check your connection." }));
  }, [view, health]);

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
        if (data.code && BLOCKING.has(data.code)) setHealth({ status: data.code, message: data.message ?? "" });
        throw new Error(data.message || "Briwon AI couldn't answer just now.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      setMessages([...next, { role: "assistant", content: "" }]);
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        answer += decoder.decode(value, { stream: true });
        if (answer.includes("\u0000ERROR")) throw new Error("The answer was interrupted.");
        setMessages([...next, { role: "assistant", content: answer.split(ACTION_MARK)[0]! }]);
      }
      const [textPart, actionPart] = answer.split(ACTION_MARK);
      let proposal: Proposal | undefined;
      if (actionPart) { try { proposal = JSON.parse(actionPart) as Proposal; } catch { throw new Error("Briwon AI's action card could not be read. Please try again."); } }
      if (!textPart!.trim() && !proposal) throw new Error("Briwon AI returned an empty answer.");
      setMessages([...next, { role: "assistant", content: textPart!, ...(proposal ? { proposal, card: { state: "pending" as const } } : {}) }]);
      if (voice && readAloud) speak(textPart! || (proposal ? `${proposal.title}. Please check and confirm.` : ""), lang);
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
  }, [busy, messages, path, readAloud, lang]);

  const updateCard = (index: number, card: CardState) =>
    setMessages((prev) => prev.map((m, i) => (i === index ? { ...m, card } : m)));

  const confirmCard = async (index: number) => {
    const m = messages[index];
    if (!m?.proposal || (m.card?.state !== "pending" && m.card?.state !== "failed")) return;
    updateCard(index, { state: "saving" });
    try {
      const res = await runAssistantAction(m.proposal.kind, m.proposal.input, m.proposal.key);
      updateCard(index, res.ok ? { state: "saved", result: res.message } : { state: "failed", result: res.message ?? "Could not save." });
      if (res.ok) router.refresh();
    } catch {
      updateCard(index, { state: "failed", result: "Could not reach the portal. Check your connection and try again." });
    }
  };

  const speech = useSpeech(lang, {
    onInterim: (t) => setInput(t),
    onFinal: (t) => { setInput(""); void send(t, undefined, true); },
  });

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
        aria-label="Ask Briwon AI"
        className="fixed bottom-5 right-5 z-40 inline-flex h-12 items-center gap-2 rounded-full bg-brand-800 px-3.5 sm:pl-4 sm:pr-5 text-sm font-semibold text-white shadow-lg shadow-brand-900/25 ring-1 ring-white/10 transition hover:bg-brand-700 focus-visible:outline-brand-400">
        <Sparkles className="size-5 text-brand-300 sm:size-[18px]" aria-hidden /> <span className="hidden sm:inline">Ask Briwon AI</span>
      </button>
    );
  }

  if (view === "minimized") {
    return (
      <button type="button" onClick={() => setView("open")} aria-label="Open Briwon AI chat"
        className="fixed bottom-5 right-5 z-40 flex w-72 max-w-[calc(100vw-2.5rem)] items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3 text-left shadow-xl hover:border-brand-200">
        <span className="grid size-8 place-items-center rounded-lg bg-brand-800 text-white"><Sparkles className="size-4" aria-hidden /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">Briwon AI</span>
          <span className="block truncate text-xs text-muted">{busy ? "Writing an answer…" : messages.length ? `${messages.filter((m) => m.role === "user").length} question(s) in this chat` : "Ready to help"}</span>
        </span>
        {busy && <TypingDots />}
      </button>
    );
  }

  const fresh = messages.length === 0;
  const contextual = pageSuggestion(path);
  const suggestions = contextual ? [contextual, ...SUGGESTIONS] : SUGGESTIONS;
  const lastIsError = messages.at(-1)?.error;

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label="Ask Briwon AI"
      onKeyDown={(e) => { if (e.key === "Escape") setView("minimized"); }}
      className="fixed inset-0 z-50 flex flex-col bg-white sm:inset-auto sm:bottom-5 sm:right-5 sm:h-[min(680px,calc(100dvh-2.5rem))] sm:w-[420px] sm:overflow-hidden sm:rounded-2xl sm:border sm:border-line sm:shadow-2xl"
    >
      <header className="flex items-center gap-3 border-b border-line bg-brand-900 px-4 py-3 text-white">
        <span className="grid size-9 place-items-center rounded-xl bg-white/10"><Sparkles className="size-[18px] text-brand-300" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Ask Briwon AI</p>
          <p className="text-[11px] text-brand-200">Type or speak · nothing is saved until you confirm</p>
        </div>
        <button type="button" onClick={toggleReadAloud} aria-pressed={readAloud} aria-label={readAloud ? "Stop reading answers aloud" : "Read answers to voice questions aloud"} title={readAloud ? "Answers to voice questions are read aloud" : "Answers are not read aloud"} className="rounded-lg p-1.5 text-brand-100 hover:bg-white/10 hover:text-white">{readAloud ? <Volume2 className="size-[18px]" /> : <VolumeX className="size-[18px]" />}</button>
        <button type="button" onClick={() => setView("minimized")} aria-label="Minimize chat" title="Minimize (keeps the chat)" className="rounded-lg p-1.5 text-brand-100 hover:bg-white/10 hover:text-white"><Minus className="size-[18px]" /></button>
        <button type="button" onClick={closeAndClear} aria-label="Close and clear chat" title="Close and clear the chat" className="rounded-lg p-1.5 text-brand-100 hover:bg-white/10 hover:text-white"><X className="size-[18px]" /></button>
      </header>

      <div ref={listRef} className="flex-1 space-y-4 overflow-y-auto bg-canvas px-4 py-4" aria-live="polite" aria-busy={busy}>
        <Bubble role="assistant">
          <p>Hi{firstName ? ` ${firstName}` : ""}! I&apos;m Briwon AI. Ask how something works, or tell me what to do, by typing or with the mic (Hindi or English). I can mark attendance, award bonus points, post announcements and admit students. I always show you a card first, and nothing is saved until you press <strong>Confirm &amp; save</strong>.</p>
        </Bubble>

        {health && health.status !== "ok" && <StatusNotice health={health} onRecheck={() => { forceRecheck.current = true; setHealth(null); }} />}

        {fresh && configured !== false && (
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted">Suggested questions</p>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button key={s} type="button" onClick={() => void send(s)} disabled={busy || configured === null}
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
        {!fresh && !busy && !lastIsError && configured !== false && (
          <div className="flex flex-wrap gap-2 pt-1">
            {["What should I do next?", "Explain my dashboard metrics."].map((s) => (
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
            <span className="size-2 animate-pulse rounded-full bg-red-500" aria-hidden /> Listening ({lang === "hi-IN" ? "Hindi" : "English"})… speak now, it sends when you stop.
          </p>
        )}
        {speech.error && !speech.listening && <p role="alert" className="mb-2 rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-900">{speech.error}</p>}
        <div className="flex items-end gap-2 rounded-xl border border-line bg-white px-3 py-2 focus-within:border-brand-400 focus-within:ring-3 focus-within:ring-brand-100">
          <label htmlFor="briwon-ai-input" className="sr-only">Ask a question</label>
          <textarea
            id="briwon-ai-input"
            ref={inputRef}
            rows={1}
            value={input}
            maxLength={2000}
            disabled={configured === false}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(input); } }}
            placeholder={configured === false ? "Briwon AI is unavailable until this is fixed" : speech.supported ? "Type, or tap the mic and speak…" : "Ask a question or give a task…"}
            className="max-h-32 min-h-[24px] flex-1 resize-none bg-transparent py-1 text-sm outline-none placeholder:text-slate-400 disabled:cursor-not-allowed"
          />
          {speech.supported && !busy && (
            <>
              <button type="button" onClick={() => changeLang(lang === "hi-IN" ? "en-IN" : "hi-IN")} disabled={speech.listening}
                aria-label={`Voice language: ${lang === "hi-IN" ? "Hindi" : "English"}. Click to switch.`} title="Voice language"
                className="h-8 shrink-0 rounded-lg border border-line px-1.5 text-[11px] font-semibold text-muted hover:border-brand-300 hover:text-brand-700 disabled:opacity-50">
                {lang === "hi-IN" ? "हिं" : "EN"}
              </button>
              <button type="button" onClick={() => (speech.listening ? speech.stop() : (stopSpeaking(), speech.start()))} disabled={configured === false}
                aria-pressed={speech.listening} aria-label={speech.listening ? "Stop listening" : "Speak a question or task"}
                className={cn("grid size-8 shrink-0 place-items-center rounded-lg disabled:opacity-50", speech.listening ? "bg-red-600 text-white hover:bg-red-700" : "bg-slate-100 text-ink hover:bg-slate-200")}>
                {speech.listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
              </button>
            </>
          )}
          {busy ? (
            <button type="button" onClick={() => abort.current?.abort()} aria-label="Stop answer" className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-ink hover:bg-slate-200"><Square className="size-3.5 fill-current" /></button>
          ) : (
            <button type="submit" aria-label="Send question" disabled={!input.trim() || configured === false} className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-700 text-white hover:bg-brand-800 disabled:bg-slate-200 disabled:text-slate-400"><ArrowUp className="size-4" /></button>
          )}
        </div>
        <p className="mt-1.5 text-center text-[10.5px] text-muted">Don&apos;t share passwords. Briwon AI can be wrong: check every card before you confirm.</p>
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
            {card.state === "saving" ? "Saving…" : card.state === "failed" ? "Try again" : "Confirm & save"}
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

const TITLES: Record<string, string> = {
  missing_key: "Briwon AI needs an API key",
  invalid_key: "The Anthropic API key was rejected",
  no_credit: "The Anthropic account has no API credit",
  model_unavailable: "The Claude model isn't available to this key",
  rate_limited: "Briwon AI is busy",
  unreachable: "Couldn't reach the AI service",
  provider_error: "The AI service returned an error",
  check_failed: "Couldn't check Briwon AI",
};

function StatusNotice({ health, onRecheck }: { health: Health; onRecheck: () => void }) {
  const blocking = BLOCKING.has(health.status);
  const d = health.deployment;
  return (
    <div role="status" className={cn("rounded-xl border p-3.5 text-sm", blocking ? "border-amber-200 bg-amber-50 text-amber-900" : "border-slate-200 bg-white text-ink")}>
      <p className="flex items-center gap-2 font-semibold"><KeyRound className="size-4" aria-hidden /> {TITLES[health.status] ?? "Briwon AI problem"}</p>
      <p className="mt-1.5 text-[13px]">{health.message}{health.httpStatus ? ` (HTTP ${health.httpStatus})` : ""}</p>
      {health.status === "missing_key" && (
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-[13px]">
          <li>In Vercel, open Settings → Environment Variables and check that <code className="rounded bg-white px-1 font-mono text-xs">ANTHROPIC_API_KEY</code> is ticked for <strong>Production</strong> (no NEXT_PUBLIC_ prefix).</li>
          <li>Redeploy the latest Production deployment so it picks up the variable.</li>
        </ol>
      )}
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] opacity-80">
        {d && <span>Deployment: {d.environment}{d.commit ? ` · ${d.commit}` : ""}</span>}
        <button type="button" onClick={onRecheck} className="inline-flex items-center gap-1 font-medium underline underline-offset-2"><RotateCw className="size-3" aria-hidden /> Check again</button>
      </p>
    </div>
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
