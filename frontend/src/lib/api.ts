import axios from 'axios';
import type { SystemStatusReport } from '@/types/admin';
import type { AskMatchResponse, InningsSummaryRecord } from '@/types/ai';
import type { AuthResponse, LoginPayload, SignupPayload, User } from '@/types/auth';
import type { ChatMessageView } from '@/types/chat';
import type { MatchScoreboard, SerializedBall } from '@/types/match';
import type {
  LeaderboardEntry,
  PredictionBucket,
  PredictionView,
  UserPredictionSummary,
} from '@/types/prediction';

export const AUTH_TOKEN_KEY = 'krikbuzz_auth_token';

const baseURL = import.meta.env.VITE_API_URL || '';

export const api = axios.create({
  baseURL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(AUTH_TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export interface HealthResponse {
  status: string;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const { data } = await api.get<HealthResponse>('/api/health');
  return data;
}

export async function fetchAdminSystemStatus(): Promise<SystemStatusReport> {
  const { data } = await api.get<SystemStatusReport>('/api/admin/system-status');
  return data;
}

export async function signupUser(payload: SignupPayload): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/api/auth/signup', payload);
  return data;
}

export async function loginUser(payload: LoginPayload): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/api/auth/login', payload);
  return data;
}

export async function fetchCurrentUser(): Promise<User> {
  const { data } = await api.get<{ user: User }>('/api/auth/me');
  return data.user;
}

export async function fetchMatches(): Promise<MatchScoreboard[]> {
  const { data } = await api.get<{ matches: MatchScoreboard[] }>('/api/matches');
  return data.matches;
}

export async function fetchMatchById(matchId: string): Promise<MatchScoreboard> {
  const { data } = await api.get<{ match: MatchScoreboard }>(`/api/matches/${encodeURIComponent(matchId)}`);
  return data.match;
}

export async function fetchMatchBalls(matchId: string, since: number): Promise<SerializedBall[]> {
  const { data } = await api.get<{ balls: SerializedBall[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/balls`,
    { params: { since } },
  );
  return data.balls;
}

export async function submitPrediction(
  matchId: string,
  payload: { innings: number; over: number; bucket: PredictionBucket },
): Promise<PredictionView> {
  const { data } = await api.post<{ prediction: PredictionView }>(
    `/api/matches/${encodeURIComponent(matchId)}/predictions`,
    payload,
  );
  return data.prediction;
}

export async function fetchLeaderboard(matchId: string): Promise<LeaderboardEntry[]> {
  const { data } = await api.get<{ leaderboard: LeaderboardEntry[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/leaderboard`,
  );
  return data.leaderboard;
}

export async function fetchMyPredictions(matchId: string): Promise<UserPredictionSummary> {
  const { data } = await api.get<UserPredictionSummary>(
    `/api/matches/${encodeURIComponent(matchId)}/predictions/me`,
  );
  return data;
}

export async function fetchChatMessages(matchId: string): Promise<ChatMessageView[]> {
  const { data } = await api.get<{ messages: ChatMessageView[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/chat`,
  );
  return data.messages;
}

export async function postChatMessage(matchId: string, text: string): Promise<ChatMessageView> {
  const { data } = await api.post<{ message: ChatMessageView }>(
    `/api/matches/${encodeURIComponent(matchId)}/chat`,
    { text },
  );
  return data.message;
}

export async function askMatchQuestion(
  matchId: string,
  question: string,
): Promise<AskMatchResponse> {
  const { data } = await api.post<AskMatchResponse>(
    `/api/matches/${encodeURIComponent(matchId)}/ask`,
    { question },
  );
  return data;
}

export async function fetchInningsSummaries(matchId: string): Promise<InningsSummaryRecord[]> {
  const { data } = await api.get<{ summaries: InningsSummaryRecord[] }>(
    `/api/matches/${encodeURIComponent(matchId)}/summaries`,
  );
  return data.summaries;
}

export interface SimulateResponse {
  matchId: string;
  action: 'step' | 'start' | 'stop' | 'reset';
  generatedBalls: SerializedBall[];
  simulatorRunning: boolean;
  scoreboard: MatchScoreboard;
}

export async function simulateMatchAction(
  matchId: string,
  payload: { action: 'step' | 'start' | 'stop' | 'reset'; count?: number },
): Promise<SimulateResponse> {
  const { data } = await api.post<SimulateResponse>(
    `/api/matches/${encodeURIComponent(matchId)}/simulate`,
    payload,
  );
  return data;
}

export function extractApiError(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { error?: string; details?: Record<string, string[] | undefined> }
      | undefined;
    if (data?.details) {
      const firstFieldError = Object.values(data.details).flat().find(Boolean);
      if (firstFieldError) return firstFieldError;
    }
    if (typeof data?.error === 'string' && data.error.trim()) {
      return data.error;
    }
  }
  return error instanceof Error ? error.message : fallback;
}
