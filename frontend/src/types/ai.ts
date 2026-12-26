export interface InningsSummaryRecord {
  id: string;
  matchCycleId: string;
  inningsNumber: number;
  teamName: string;
  highlights: string[];
  source: 'AI' | 'FALLBACK';
  createdAt: string;
}

export interface AskMatchResponse {
  answer: string;
  source?: 'AI' | 'VERIFIED';
}
