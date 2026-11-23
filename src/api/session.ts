import * as Keychain from 'react-native-keychain';
import type { AuthUser } from './authApi';

// In-memory copies, for every synchronous getToken()/getUser() call site (apiFetch reads
// getToken() on every request — making that async would mean threading await through
// everything). react-native-keychain (Android Keystore / iOS Keychain, not plaintext) is the
// durable copy, restored once at startup by restoreSession() — see App.tsx's bootstrap.
let currentUser: AuthUser | null = null;
let currentToken: string | null = null;

const KEYCHAIN_SERVICE = 'com.dhunmode.session';

export async function setSession(user: AuthUser, token: string) {
  currentUser = user;
  currentToken = token;
  try {
    await Keychain.setGenericPassword(user.id, JSON.stringify({ user, token }), { service: KEYCHAIN_SERVICE });
  } catch {
    // best-effort — this run still works from the in-memory copy either way; only a future
    // restart would notice persistence didn't actually happen.
  }
}

export function getToken() {
  return currentToken;
}

export function getUser() {
  return currentUser;
}

export async function clearSession() {
  currentUser = null;
  currentToken = null;
  try {
    await Keychain.resetGenericPassword({ service: KEYCHAIN_SERVICE });
  } catch {
    // best-effort — the in-memory session is already cleared regardless
  }
}

// Called once, at app startup (App.tsx) — populates the in-memory session from Keychain if one
// was saved, so closing and reopening the app doesn't land back at the Welcome screen. Doesn't
// verify the token still works server-side (a password reset or a logout elsewhere could have
// invalidated it since) — App.tsx's bootstrap does that next, via GET /auth/me.
export async function restoreSession(): Promise<{ user: AuthUser; token: string } | null> {
  try {
    const creds = await Keychain.getGenericPassword({ service: KEYCHAIN_SERVICE });
    if (!creds) return null;
    const parsed = JSON.parse(creds.password) as { user: AuthUser; token: string };
    currentUser = parsed.user;
    currentToken = parsed.token;
    return parsed;
  } catch {
    return null;
  }
}
