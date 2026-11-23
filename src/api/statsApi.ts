import { apiFetch } from './http';

export type TodayStats = { date: string; focusMs: number; sessions: number; blockedAttempts: number };

// Unlike every other endpoint, /stats/today returns the object directly, no { today: ... } envelope.
export const getTodayStats = () => apiFetch<TodayStats>('/stats/today');
