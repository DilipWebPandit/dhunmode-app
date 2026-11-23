import { apiFetch } from './http';

export type SessionStatus = 'active' | 'paused' | 'completed' | 'cancelled';

export type ApiFocusSession = {
  id: string;
  status: SessionStatus;
  startedAt: string;
  endsAt: string | null; // only while active
  remainingMs: number | null; // only while paused
  durationMs: number;
  strict: boolean;
  focusedMs: number;
  blockedAttempts: number;
  siteCount: number;
  endedAt: string | null;
};

export type CurrentSession = { session: ApiFocusSession | null; serverTime: string };
export type SessionResponse = { session: ApiFocusSession; serverTime: string };

export const getCurrentSession = () => apiFetch<CurrentSession>('/focus/current');

export const startSession = (minutes: number, strict = false) =>
  apiFetch<SessionResponse>('/focus/start', { method: 'POST', body: JSON.stringify({ minutes, strict }) });

export const pauseSession = () => apiFetch<SessionResponse>('/focus/pause', { method: 'POST' });
export const resumeSession = () => apiFetch<SessionResponse>('/focus/resume', { method: 'POST' });
export const endSession = () => apiFetch<SessionResponse>('/focus/end', { method: 'POST' });

export const getHistory = (limit = 50, before?: string) =>
  apiFetch<{ sessions: ApiFocusSession[]; nextBefore: string | null }>(
    `/focus/history?limit=${limit}${before ? `&before=${encodeURIComponent(before)}` : ''}`,
  );
