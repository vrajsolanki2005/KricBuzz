import { useState, useEffect, useCallback, useRef, FormEvent } from "react";
import { apiFetch } from "./api";
import { SkeletonCard, EmptyState, ErrorState } from "./components";

type ChatMsg = { id: number; match_id: string; user_id: string; user_name: string; message: string; created_at: string };

type Props = {
  matchId: string;
  incoming: ChatMsg | null;
};

export function ChatTab({ matchId, incoming }: Props) {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const data = await apiFetch<{ messages: ChatMsg[] }>(`/api/matches/${matchId}/chat`);
      setMessages(data.messages);
      setStatus("ok");
    } catch (e) {
      setError((e as Error).message);
      setStatus("error");
    }
  }, [matchId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!incoming) return;
    setMessages(prev => prev.some(m => m.id === incoming.id) ? prev : [...prev, incoming]);
  }, [incoming]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setSending(true);
    setSendError("");
    try {
      await apiFetch(`/api/matches/${matchId}/chat`, {
        method: "POST",
        body: JSON.stringify({ text: trimmed }),
      });
      setText("");
    } catch (err) {
      setSendError((err as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex flex-col gap-gutter-sm flex-1">
      {status === "loading" && <SkeletonCard lines={3} />}
      {status === "error" && <ErrorState message={error} onRetry={load} />}
      {status === "ok" && messages.length === 0 && (
        <EmptyState icon="chat" title="No messages yet" body="Be the first to comment on the match." />
      )}
      {status === "ok" && messages.length > 0 && (
        <div className="flex flex-col gap-gutter-sm">
          {messages.map(m => (
            <div key={m.id} className="p-gutter-lg rounded-lg bg-surface-container border border-outline-variant flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-sm text-primary">{m.user_name}</span>
                <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                  {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
              <p className="font-body text-body-md text-on-surface text-pretty">{m.message}</p>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
      )}

      <form onSubmit={send} className="flex items-center gap-gutter-sm sticky bottom-0 bg-surface-container-low border-t border-outline-variant p-gutter-lg -mx-gutter-lg -mb-gutter-lg mt-auto">
        <label htmlFor="chat-input" className="sr-only">Send message to match chat</label>
        <input id="chat-input" type="text" value={text} onChange={e => setText(e.target.value)}
          placeholder="Comment on the match..."
          aria-label="Send message to match chat"
          className="flex-1 min-h-touch-min px-gutter-md rounded bg-surface-container border border-outline-variant text-on-surface placeholder-on-surface-variant font-body text-body-md focus:outline-none focus:border-accent focus-visible:ring-2 focus-visible:ring-accent" />
        <button type="submit" disabled={sending || !text.trim()}
          className="min-h-touch-min min-w-touch-min px-gutter-lg rounded bg-primary-container text-on-primary-container font-label text-label-lg disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          Send
        </button>
      </form>
      {sendError && <p role="alert" className="font-body text-body-sm text-error px-gutter-lg">{sendError}</p>}
    </div>
  );
}
