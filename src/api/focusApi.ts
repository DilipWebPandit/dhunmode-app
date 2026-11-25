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

// appCount = apps blocked on this phone (they live on-device, not in /api/sites). Lets the
// backend accept an app-only session instead of 422 no_sites.
export const startSession = (minutes: number, strict = false, appCount = 0) =>
  apiFetch<SessionResponse>('/focus/start', { method: 'POST', body: JSON.stringify({ minutes, strict, appCount }) });

export const pauseSession = () => apiFetch<SessionResponse>('/focus/pause', { method: 'POST' });
export const resumeSession = () => apiFetch<SessionResponse>('/focus/resume', { method: 'POST' });
export const endSession = () => apiFetch<SessionResponse>('/focus/end', { method: 'POST' });

export const getHistory = (limit = 50, before?: string) =>
  apiFetch<{ sessions: ApiFocusSession[]; nextBefore: string | null }>(
    `/focus/history?limit=${limit}${before ? `&before=${encodeURIComponent(before)}` : ''}`,
  );
