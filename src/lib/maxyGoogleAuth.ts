// Optional Maxy Academy authentication (Email/Password + Google OAuth).
// Guest usage never depends on this module.

const GOOGLE_CLIENT_ID =
  (import.meta as any).env?.VITE_GOOGLE_CLIENT_ID ||
  "352323942326-bp0gkl1m2ipcd1ararbkcitiec6bgj7u.apps.googleusercontent.com";

const GIS_SRC = "https://accounts.google.com/gsi/client";
const GOOGLE_LOGIN_PRIMARY = "https://cms.maxy.academy/api/v1/acer/google-login";
const GOOGLE_LOGIN_FALLBACK = "https://api.maxy.academy/api/v1/auth/google";
const EMAIL_LOGIN_URL = "https://api.maxy.academy/api/v1/auth/login";
const EMAIL_REGISTER_URL = "https://api.maxy.academy/api/v1/auth/register";

const STORAGE_AUTH_USER = "maxy_auth_user";
const STORAGE_USER = "maxy_user";
const STORAGE_TOKEN = "maxy_access_token";

export const MAXY_AUTH_CHANGED_EVENT = "maxy-auth-changed";

export interface MaxyAuthUser {
  id: number;
  name: string;
  email: string;
  type: string;
  profile_picture: string | null;
  phone: string | null;
  token?: string;
}

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrides?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: GoogleTokenResponse) => void;
            error_callback?: (error: { type?: string; message?: string }) => void;
          }) => GoogleTokenClient;
        };
      };
    };
  }
}

/* ------------------------------------------------------------------ */
/* GIS script loader with retry                                        */
/* ------------------------------------------------------------------ */

let gisLoadPromise: Promise<void> | null = null;

function isGisReady(): boolean {
  return typeof window !== "undefined" && !!window.google?.accounts?.oauth2;
}

function injectGisScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    // Remove any previously failed copy so a retry gets a fresh request.
    document
      .querySelectorAll<HTMLScriptElement>('script[data-maxy-gis="1"]')
      .forEach((el) => el.remove());

    const script = document.createElement("script");
    script.src = GIS_SRC;
    script.async = true;
    script.defer = true;
    script.dataset.maxyGis = "1";
    script.onload = () => (isGisReady() ? resolve() : reject(new Error("GIS loaded but unavailable")));
    script.onerror = () => reject(new Error("Gagal memuat Google Identity Services"));
    document.head.appendChild(script);
  });
}

function waitForGis(timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (isGisReady()) return resolve(true);
    const start = Date.now();
    const timer = window.setInterval(() => {
      if (isGisReady()) {
        window.clearInterval(timer);
        resolve(true);
      } else if (Date.now() - start > timeoutMs) {
        window.clearInterval(timer);
        resolve(false);
      }
    }, 100);
  });
}

export function loadGoogleIdentityServices(maxRetries = 2): Promise<void> {
  if (isGisReady()) return Promise.resolve();
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = (async () => {
    // The <script> tag in index.html may still be loading — give it a moment.
    if (await waitForGis(3000)) return;

    let lastError: unknown = null;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        await injectGisScript();
        return;
      } catch (err) {
        lastError = err;
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    }
    throw lastError instanceof Error
      ? lastError
      : new Error("Gagal memuat Google Identity Services");
  })().catch((err) => {
    gisLoadPromise = null; // allow future retries
    throw err;
  });

  return gisLoadPromise;
}

/* ------------------------------------------------------------------ */
/* Session storage                                                     */
/* ------------------------------------------------------------------ */

function notifyAuthChanged() {
  try {
    window.dispatchEvent(new CustomEvent(MAXY_AUTH_CHANGED_EVENT));
  } catch {
    /* ignore */
  }
}

function persistSession(user: MaxyAuthUser) {
  try {
    const serialized = JSON.stringify(user);
    localStorage.setItem(STORAGE_AUTH_USER, serialized);
    localStorage.setItem(STORAGE_USER, serialized);
    if (user.token) localStorage.setItem(STORAGE_TOKEN, user.token);
  } catch {
    /* storage may be unavailable (private mode) */
  }
  notifyAuthChanged();
}

export function getStoredUser(): MaxyAuthUser | null {
  try {
    const raw = localStorage.getItem(STORAGE_AUTH_USER) || localStorage.getItem(STORAGE_USER);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || !parsed.email) return null;
    const token = parsed.token || localStorage.getItem(STORAGE_TOKEN) || undefined;
    return { ...parsed, token } as MaxyAuthUser;
  } catch {
    return null;
  }
}

export function logoutMaxyUser(): void {
  try {
    localStorage.removeItem(STORAGE_AUTH_USER);
    localStorage.removeItem(STORAGE_USER);
    localStorage.removeItem(STORAGE_TOKEN);
  } catch {
    /* ignore */
  }
  notifyAuthChanged();
}

/* ------------------------------------------------------------------ */
/* Response helpers                                                    */
/* ------------------------------------------------------------------ */

class MaxyHttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function extractMessage(body: any, fallback: string): string {
  if (!body || typeof body !== "object") return fallback;
  if (typeof body.message === "string" && body.message) return body.message;
  if (typeof body.error === "string" && body.error) return body.error;
  if (body.errors && typeof body.errors === "object") {
    const first = Object.values(body.errors)[0];
    if (Array.isArray(first) && typeof first[0] === "string") return first[0];
    if (typeof first === "string") return first;
  }
  return fallback;
}

function normalizeUser(body: any): MaxyAuthUser {
  const data = body?.data ?? body;
  const rawUser = data?.user ?? data;
  const token: string | undefined =
    data?.token ?? data?.access_token ?? body?.token ?? body?.access_token ?? rawUser?.token;

  if (!rawUser || typeof rawUser !== "object" || !rawUser.email) {
    throw new Error("Respons server tidak berisi data pengguna.");
  }

  return {
    id: Number(rawUser.id ?? 0),
    name: String(rawUser.name ?? rawUser.email),
    email: String(rawUser.email),
    type: String(rawUser.type ?? "user"),
    profile_picture: rawUser.profile_picture ?? rawUser.avatar ?? rawUser.picture ?? null,
    phone: rawUser.phone ?? null,
    token,
  };
}

async function postJson(url: string, payload: unknown): Promise<any> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
  });

  let body: any = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (!res.ok) {
    throw new MaxyHttpError(extractMessage(body, `Permintaan gagal (HTTP ${res.status}).`), res.status);
  }
  if (body && body.success === false) {
    // Logical failure on a 200 response — treat as a client error (no fallback).
    throw new MaxyHttpError(extractMessage(body, "Autentikasi gagal."), 200);
  }
  return body;
}

/** Network failure (fetch rejected) or 5xx -> eligible for fallback. */
function shouldFallback(err: unknown): boolean {
  if (err instanceof MaxyHttpError) return err.status >= 500;
  return true; // fetch() rejected -> network/CORS failure
}

/* ------------------------------------------------------------------ */
/* Google login                                                        */
/* ------------------------------------------------------------------ */

function requestGoogleAccessToken(): Promise<string> {
  return new Promise((resolve, reject) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      reject(new Error("Google Identity Services belum siap. Coba lagi."));
      return;
    }

    let settled = false;
    const client = oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: "email profile openid",
      callback: (response) => {
        if (settled) return;
        settled = true;
        if (response.error || !response.access_token) {
          const reason = response.error === "access_denied"
            ? "Akses Google ditolak."
            : response.error_description || response.error || "Login Google gagal.";
          reject(new Error(reason));
          return;
        }
        resolve(response.access_token);
      },
      error_callback: (error) => {
        if (settled) return;
        settled = true;
        if (error?.type === "popup_closed") {
          reject(new Error("Popup Google ditutup sebelum login selesai."));
        } else if (error?.type === "popup_failed_to_open") {
          reject(new Error("Popup Google diblokir browser. Izinkan popup lalu coba lagi."));
        } else {
          reject(new Error(error?.message || "Login Google dibatalkan."));
        }
      },
    });

    client.requestAccessToken();
  });
}

export async function signInWithGoogle(clientApp: string): Promise<MaxyAuthUser> {
  await loadGoogleIdentityServices();
  const accessToken = await requestGoogleAccessToken();
  const payload = { access_token: accessToken, client_app: clientApp };

  let body: any;
  try {
    body = await postJson(GOOGLE_LOGIN_PRIMARY, payload);
  } catch (err) {
    if (!shouldFallback(err)) throw err;
    try {
      body = await postJson(GOOGLE_LOGIN_FALLBACK, payload);
    } catch (fallbackErr) {
      if (shouldFallback(fallbackErr)) {
        throw new Error("Server Maxy Academy tidak dapat dihubungi. Periksa koneksi Anda.");
      }
      throw fallbackErr;
    }
  }

  const user = normalizeUser(body);
  persistSession(user);
  return user;
}

/* ------------------------------------------------------------------ */
/* Email / password                                                    */
/* ------------------------------------------------------------------ */

async function emailRequest(url: string, payload: unknown): Promise<any> {
  try {
    return await postJson(url, payload);
  } catch (err) {
    if (!(err instanceof MaxyHttpError)) {
      throw new Error("Server Maxy Academy tidak dapat dihubungi. Periksa koneksi Anda.");
    }
    throw err;
  }
}

export async function loginWithEmail(email: string, password: string): Promise<MaxyAuthUser> {
  const body = await emailRequest(EMAIL_LOGIN_URL, { email, password, client_app: "web" });
  const user = normalizeUser(body);
  persistSession(user);
  return user;
}

export async function registerWithEmail(name: string, email: string, password: string): Promise<MaxyAuthUser> {
  const body = await emailRequest(EMAIL_REGISTER_URL, { name, email, password, client_app: "web" });
  let user: MaxyAuthUser;
  try {
    user = normalizeUser(body);
  } catch {
    // Some backends don't return the user on register — sign in right away instead.
    return loginWithEmail(email, password);
  }
  if (!user.token) return loginWithEmail(email, password);
  persistSession(user);
  return user;
}
