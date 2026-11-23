// /mobile-login and /mobile-register are now deployed to production — confirmed 2026-11-09 via
// a direct request to api.dhunmode.com (got the expected validation error, not a 404). No more
// LAN-IP/emulator workarounds needed; this is the real address, usable from any network.
export const API_BASE_URL = "https://api.dhunmode.com/api";

// Google Cloud → Clients → "DhunMode Web (backend)". The WEB client ID, deliberately — Credential
// Manager's serverClientId, and what the backend verifies tokens against. Public, not a secret.
export const GOOGLE_WEB_CLIENT_ID = '55329247210-8rp06gsa279soucm7tvqhlbehb37lnmk.apps.googleusercontent.com';
