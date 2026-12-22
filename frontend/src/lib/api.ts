import axios from 'axios';
import type { AuthResponse, LoginPayload, SignupPayload, User } from '@/types/auth';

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
