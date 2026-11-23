import { NativeModules, Platform } from 'react-native';
import { GOOGLE_WEB_CLIENT_ID } from '../api/config';

// See GoogleAuthModule.kt. Resolves with a Google ID token, or rejects with code
// 'cancelled' | 'no_account' | 'google_error' | 'bad_credential' | 'no_activity'.
const { GoogleAuth } = NativeModules;

export function getGoogleIdToken(): Promise<string> {
  if (Platform.OS !== 'android') return Promise.reject(Object.assign(new Error('Android only'), { code: 'unsupported' }));
  return GoogleAuth.signIn(GOOGLE_WEB_CLIENT_ID);
}

export function clearGoogleAccount(): Promise<void> {
  if (Platform.OS !== 'android') return Promise.resolve();
  return GoogleAuth.signOut();
}
