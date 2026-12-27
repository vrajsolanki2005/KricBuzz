import { useState, FormEvent } from "react";
import { apiFetch } from "./api";

const SUGGESTIONS = [
  "What is the current score?",
  "Who is the top scorer?",
  "What is the required run rate?",
  "Who is bowling now?",
];

type AnswerState = { phase: "idle" } | { phase: "loading" } | { phase: "answered"; question: string; answer: string } | { phase: "error"; message: string };

export function AskTab({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState("");
  const [state, setState] = useState<AnswerState>({ phase: "idle" });

  async function ask(q: string) {
    if (!q.trim()) return;
    setState({ phase: "loading" });
    try {
      const data = await apiFetch<{ answer: string }>(`/api/matches/${matchId}/ask`, {
        method: "POST",
        body: JSON.stringify({ question: q.trim() }),
      });
      setState({ phase: "answered", question: q.trim(), answer: data.answer });
    } catch (e) {
      setState({ phase: "error", message: (e as Error).message });
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    ask(question);
  }

  const cannotAnswer = state.phase === "answered" && state.answer.startsWith("I can't answer");

  return (
    <div className="flex flex-col gap-gutter-lg">
      <form onSubmit={handleSubmit} className="flex items-center gap-gutter-sm">
        <label htmlFor="ask-input" className="sr-only">Ask a question about this match</label>
        <input id="ask-input" type="text" value={question} onChange={e => setQuestion(e.target.value)}
          placeholder="Ask about players, overs, or stats..."
          aria-label="Ask a question about this match"
          className="flex-1 min-h-touch-min px-gutter-md rounded bg-surface-container-low border border-outline-variant text-on-surface placeholder-on-surface-variant font-body text-body-md focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent" />
        <button type="submit" disabled={state.phase === "loading" || !question.trim()}
          className="min-h-touch-min min-w-touch-min px-gutter-lg rounded bg-primary-container text-on-primary-container font-label text-label-lg disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          Ask
        </button>
      </form>

      <section aria-label="Suggested questions">
        <span className="font-label text-label-sm text-on-surface-variant">SUGGESTED</span>
        <div className="flex flex-col gap-gutter-sm mt-gutter-sm">
          {SUGGESTIONS.map(s => (
            <button key={s} type="button" onClick={() => { setQuestion(s); ask(s); }}
              className="min-h-touch-min px-gutter-lg py-gutter-sm rounded-lg bg-surface-container-low border border-outline-variant text-left text-on-surface hover:border-accent flex items-center justify-between gap-gutter-sm transition-colors duration-state-change focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
              <span className="font-body text-body-md">{s}</span>
              <span className="material-symbols-outlined text-title-md text-primary shrink-0" aria-hidden="true">arrow_forward</span>
            </button>
          ))}
        </div>
      </section>

      {state.phase === "loading" && (
        <div className="p-gutter-lg rounded-lg bg-surface-container border border-outline-variant animate-pulse">
          <div className="h-4 w-3/4 rounded bg-surface-container-highest mb-gutter-sm" />
          <div className="h-3 w-full rounded bg-surface-container-highest" />
        </div>
      )}

      {state.phase === "answered" && !cannotAnswer && (
        <section className="p-gutter-lg rounded-lg bg-surface-container border border-outline-variant flex flex-col gap-gutter-sm"
          aria-live="polite" aria-atomic="true">
          <span className="font-label text-label-sm text-primary">MATCH DATA</span>
          <h2 className="font-title text-title-md text-on-surface">{state.question}</h2>
          <p className="font-body text-body-md text-on-surface text-pretty">{state.answer}</p>
        </section>
      )}

      {state.phase === "answered" && cannotAnswer && (
        <section className="p-gutter-lg rounded-lg bg-surface-container-low border border-outline-variant flex items-start gap-gutter-md"
          aria-live="polite" aria-atomic="true">
          <span className="material-symbols-outlined text-title-md text-on-surface-variant shrink-0" aria-hidden="true">info</span>
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-title text-title-md text-on-surface">Can't answer from match data</span>
            <p className="font-body text-body-sm text-on-surface-variant text-pretty">
              That question goes beyond the live scorecard and ball-by-ball feed. Try asking about current batters, bowlers, or run rates.
            </p>
          </div>
        </section>
      )}

      {state.phase === "error" && (
        <p role="alert" className="font-body text-body-sm text-error">{state.message}</p>
      )}
    </div>
  );
}
