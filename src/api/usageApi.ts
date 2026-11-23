import { apiFetch } from './http';

export type ReportBlockedResult = { recorded: true } | { recorded: false; reason: 'no_active_session' | 'not_blocked' };

// 200 with recorded:false is a normal, expected outcome (no active session, or the domain isn't on
// the enabled list) — not an error. Only a thrown ApiError (network/validation/etc.) is a failure.
export const reportBlocked = (domain: string) =>
  apiFetch<ReportBlockedResult>('/usage/blocked', { method: 'POST', body: JSON.stringify({ domain }) });
