import { useEffect, useRef, useState, type FormEvent } from 'react';
import axios from 'axios';
import { AlertCircle, MessageCircle, RefreshCw, Send } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PlayerAvatar } from '@/components/brand/TeamIdentity';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/context/AuthContext';
import type { StreamConnectionState } from '@/hooks/useMatchStream';
import { extractApiError, postChatMessage } from '@/lib/api';
import type { ChatMessageView } from '@/types/chat';

function formatChatError(err: unknown): { message: string; retryable: boolean } {
  if (axios.isAxiosError(err)) {
    const status = err.response?.status;
    const serverMsg = extractApiError(err, '');
    if (status === 401) {
      return {
        message: 'Your session expired. Please log in again to send messages.',
        retryable: false,
      };
    }
    if (status === 422) {
      return {
        message: serverMsg || 'Message blocked by content moderation.',
        retryable: false,
      };
    }
    if (status === 429) {
      return {
        message: serverMsg || 'Too many messages. Please wait a few seconds before sending again.',
        retryable: true,
      };
    }
    if (status === 503) {
      return {
        message:
          serverMsg ||
          'Chat moderation is temporarily busy. Your message was kept below — try again shortly.',
        retryable: true,
      };
    }
  }
  return {
    message: extractApiError(err, 'Unable to send message. Please check your connection and retry.'),
    retryable: true,
  };
}

export function FanChatPanel({
  matchId,
  messages,
  connectionState,
}: {
  matchId: string;
  messages: ChatMessageView[];
  connectionState?: StreamConnectionState;
}) {
  const { user } = useAuth();
  const [text, setText] = useState('');
  const [errorState, setErrorState] = useState<{ message: string; retryable: boolean } | null>(null);
  const [isSending, setIsSending] = useState(false);
  const logRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = logRef.current;
    if (!el) return;
    const isNearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    if (isNearBottom) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length]);

  const sendText = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed || !user || isSending) return;

    setErrorState(null);
    setIsSending(true);
    try {
      await postChatMessage(matchId, trimmed);
      // Clear input ONLY after the server accepts & persists the message.
      setText('');
      if (logRef.current) {
        logRef.current.scrollTop = logRef.current.scrollHeight;
      }
    } catch (err) {
      // Input `text` is intentionally preserved so the user can edit or retry!
      setErrorState(formatChatError(err));
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendText(text);
  };

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-surface/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageCircle className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="font-display text-xl font-extrabold uppercase tracking-wide text-white">
            Fan Zone
          </h2>
        </div>
        {connectionState === 'live' ? (
          <Badge variant="live" className="px-2 py-0 text-[10px]">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            Live
          </Badge>
        ) : (
          <Badge variant="neutral" className="px-2 py-0 text-[10px]">
            {connectionState ?? 'Ready'}
          </Badge>
        )}
      </div>

      <div className="space-y-3 p-4">
        <div
          ref={logRef}
          role="log"
          aria-label="Fan Zone live chat messages"
          aria-live="polite"
          className="sport-scroll h-64 space-y-3 overflow-y-auto rounded-xl border border-border bg-[#0A1320] p-3"
        >
          {messages.length === 0 ? (
            <p className="py-16 text-center text-xs text-muted-foreground">
              The stadium is quiet! Drop the first cheer in Fan Zone.
            </p>
          ) : (
            messages.map((msg) => {
              const isMine = user?.id === msg.userId;
              return (
                <div key={msg.id} className="flex items-start gap-2.5">
                  <PlayerAvatar
                    name={msg.userName}
                    teamCode={isMine ? 'IND' : 'AUS'}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className={`truncate text-xs font-bold ${isMine ? 'text-gold' : 'text-accent'}`}>
                        {msg.userName}
                      </span>
                      <time className="shrink-0 text-[10px] text-muted-foreground tabular-nums">
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </time>
                    </div>
                    <p className="mt-0.5 break-words text-sm leading-snug text-slate-100">
                      {msg.text}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {errorState && (
          <div
            role="alert"
            className="flex items-start justify-between gap-2 rounded-lg border border-danger/45 bg-danger/10 px-3 py-2 text-xs text-[#FCA5A5]"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{errorState.message}</span>
            </div>
            {errorState.retryable && text.trim() && (
              <button
                type="button"
                disabled={isSending}
                onClick={() => void sendText(text)}
                className="inline-flex shrink-0 items-center gap-1 rounded bg-white/10 px-2 py-1 font-semibold text-white hover:bg-white/20 disabled:opacity-50"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry
              </button>
            )}
          </div>
        )}

        {user ? (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-1.5">
            <div className="flex gap-2">
              <label htmlFor="fan-chat-input" className="sr-only">
                Write a message in Fan Zone
              </label>
              <input
                id="fan-chat-input"
                type="text"
                maxLength={300}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="React to the match..."
                className="min-w-0 flex-1 rounded-lg border border-border bg-[#0A1320] px-3 py-2 text-sm text-white placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-gold"
              />
              <Button type="submit" disabled={isSending || !text.trim()} className="px-3">
                <Send className="h-4 w-4" aria-hidden="true" />
                <span className="sr-only">Send</span>
              </Button>
            </div>
            <p className="text-right text-[10px] text-muted-foreground tabular-nums">
              {text.length}/300 • AI Moderated • 5 msgs / 10s
            </p>
          </form>
        ) : (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2.5 text-xs">
            <span className="text-muted-foreground">Log in to join the Fan Zone.</span>
            <Link to="/login" className="font-bold text-gold hover:underline">
              Log in
            </Link>
          </div>
        )}
      </div>
    </Card>
  );
}
