import { API_BASE_URL } from './config';
import { apiFetch, ApiError } from './http';

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  timezone: string;
  createdAt: string;
};

export type AuthResult = {
  user: AuthUser;
  token: string;
};

// login/register have no token yet (they're what produce one), so they can't go through
// apiFetch (which requires one) — same shape minus the Authorization header.
async function postAuth(path: string, body: unknown): Promise<AuthResult> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'network_error', "Can't reach the server. Check your connection and try again.");
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const error = data?.error ?? {};
    throw new ApiError(response.status, error.code ?? 'unknown_error', error.message ?? 'Something went wrong.', error.details);
  }

  return data as AuthResult;
}

// Calls /api/auth/mobile-login, not the website's /api/auth/login — the app has no cookie jar tied
// to a browser origin, so the backend returns the session token in the body instead (same pattern
// already used by the Chrome extension's connect flow; see focus-mode-backend's authController.js).
export function login(email: string, password: string): Promise<AuthResult> {
  return postAuth('/auth/mobile-login', { email, password });
}

// Same relationship to /api/auth/register as mobile-login has to /login. Sends the device's own
// timezone, same as the website's registerUser thunk does via Intl — otherwise every mobile
// account would default to UTC and "today" would be wrong in the user's own stats later.
export function register(name: string, email: string, password: string): Promise<AuthResult> {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return postAuth('/auth/mobile-register', { name, email, password, timezone });
}

// Google sign-in: the ID token from getGoogleIdToken(), verified server-side by
// /api/auth/mobile-google, which returns the same { user, token } as mobile-login.
export function googleLogin(idToken: string): Promise<AuthResult> {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return postAuth('/auth/mobile-google', { idToken, timezone });
}


// /api/auth/logout now recognizes a Bearer token as well as the website's cookie (backend fix,
// 2026-11-10 — it previously only ever checked the cookie, so a mobile call did nothing).
export function logout(): Promise<void> {
  return apiFetch('/auth/logout', { method: 'POST' });
}

// Permanently deletes the account and everything stored against it (POST /api/auth/delete-account,
// added 2026-12-03 — Google Play requires in-app account deletion). An account with a password must
// send it; a Google-only account has none, so leaving it empty is fine — the server decides which.
export function deleteAccount(password: string): Promise<void> {
  return apiFetch('/auth/delete-account', {
    method: 'POST',
    body: JSON.stringify(password ? { password } : {}),
  });
}

// Confirms a restored token still works server-side — it can be revoked (password reset, a
// logout triggered from another device) without this device's own copy knowing. Same reason
// the website's AuthBootstrap calls this on every load, not just once at signup.
export function getMe(): Promise<{ user: AuthUser }> {
  return apiFetch('/auth/me');
}
