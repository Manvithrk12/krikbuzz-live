import { useState, type FormEvent } from 'react';
import { AlertCircle, RefreshCw, Send, ShieldCheck, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { askMatchQuestion, extractApiError } from '@/lib/api';

interface Exchange {
  id: number;
  question: string;
  answer: string;
  source?: 'AI' | 'VERIFIED';
}

const SUGGESTIONS = [
  'Who is the top scorer?',
  'What is the current run rate?',
  'Which bowler has taken the most wickets?',
  'What happened in the previous over?',
  'How many runs are required to win?',
];

export function AskMatchPanel({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState('');
  const [lastFailedQuestion, setLastFailedQuestion] = useState('');
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const submitQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || isLoading) return;

    setError('');
    setLastFailedQuestion('');
    setIsLoading(true);
    try {
      const response = await askMatchQuestion(matchId, trimmed);
      setExchanges((prev) => [
        { id: Date.now(), question: trimmed, answer: response.answer, source: response.source },
        ...prev.slice(0, 5),
      ]);
      setQuestion('');
    } catch (err) {
      setLastFailedQuestion(trimmed);
      setError(extractApiError(err, 'Unable to reach your AI analyst right now.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitQuestion(question);
  };

  return (
    <Card className="overflow-hidden border-accent/25 p-0">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-surface/80 px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent/15 text-accent ring-1 ring-accent/35">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <h2 className="font-display text-lg font-extrabold uppercase tracking-wide text-white">
            Your AI Cricket Analyst
          </h2>
        </div>
        <Badge variant="info" className="px-2 py-0 text-[10px]">
          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
          Grounded
        </Badge>
      </div>

      <div className="space-y-3 p-4">
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((item) => (
            <button
              key={item}
              type="button"
              disabled={isLoading}
              onClick={() => void submitQuestion(item)}
              className="rounded-full border border-border bg-[#0A1320] px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-accent/60 hover:text-white disabled:opacity-50"
            >
              {item}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2">
          <label htmlFor="ask-match-input" className="sr-only">
            Ask your AI cricket analyst
          </label>
          <input
            id="ask-match-input"
            type="text"
            maxLength={300}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about scores, wickets, RR..."
            className="min-w-0 flex-1 rounded-lg border border-border bg-[#0A1320] px-3 py-2 text-sm text-white placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-accent"
          />
          <Button type="submit" disabled={isLoading || !question.trim()} className="px-3">
            <Send className="h-4 w-4" aria-hidden="true" />
            <span className="sr-only">Ask</span>
          </Button>
        </form>

        {isLoading && (
          <div className="flex items-center gap-2 rounded-lg border border-accent/25 bg-accent/10 px-3 py-2 text-xs text-accent">
            <span className="h-2 w-2 rounded-full bg-accent animate-ping" aria-hidden="true" />
            <span>Checking verified match statistics...</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-lg border border-danger/45 bg-danger/10 px-3 py-2 text-xs text-[#FCA5A5]"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            {lastFailedQuestion && (
              <button
                type="button"
                onClick={() => void submitQuestion(lastFailedQuestion)}
                className="inline-flex shrink-0 items-center gap-1 rounded bg-white/10 px-2 py-1 font-semibold text-white hover:bg-white/20"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry
              </button>
            )}
          </div>
        )}

        {exchanges.length > 0 && (
          <ul className="space-y-2.5 border-t border-border pt-3">
            {exchanges.map((ex) => (
              <li key={ex.id} className="space-y-1.5 text-xs">
                <div className="ml-6 break-words rounded-xl rounded-tr-sm border border-border bg-surface px-3 py-2 text-right font-medium text-white">
                  {ex.question}
                </div>
                <div className="mr-4 space-y-1 break-words rounded-xl rounded-tl-sm border border-accent/25 bg-[#0A1320] px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-accent">
                      Analyst
                    </span>
                    {ex.source && (
                      <Badge variant={ex.source === 'AI' ? 'info' : 'neutral'} className="px-1.5 py-0 text-[10px]">
                        {ex.source === 'AI' ? 'AI' : 'Verified Data'}
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm leading-snug text-slate-100">{ex.answer}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
