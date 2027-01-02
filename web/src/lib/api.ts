import { closeAccount, currentAccount, idFromUsername, keyFor, openAccount } from "./account";
import { rememberLoginOnlyForSignedOut } from "./loginPrefs";
import { forgetCache } from "./persist";
import { shareStatsHeaders } from "./privacy";
import { canDownloadFiles, embedHeaders, telegramDownload } from "./telegram";

// Thin client for the Worker proxy at /api/ek/* (which forwards to https://my.e-klase.lv/family/api).
// See docs/API.md for every endpoint and its response shape.

export class AuthError extends Error {}

/** Error from the E-klase API. `status` is the HTTP status, `type` the API's error type and `code` its finer reason, if present. */
export class ApiError extends Error {
  constructor(public status: number, message: string, public type?: string, public code?: string) {
    super(message);
  }
}

/**
 * The feature needs E-klase's paid "Ģimenes komplekts" (403 `{type: "SecurityError", code: "PremiumSubscriptionRequired"}`).
 * Callers fall back to what free accounts can read (mostly the diary) instead of showing an error.
 */
export const isPremiumError = (e: unknown) => e instanceof ApiError && (e.code === "PremiumSubscriptionRequired" || e.type === "PremiumSubscriptionRequired");

// Per endpoint, what this page load learnt about it: true = premium only, false = it answers. While the first request
// is out, the rest wait for it, so a free account gets one 403 per endpoint, not one per subject.
const premiumOnly = new Map<string, boolean | Promise<boolean>>();

// It is one subscription behind all of them, so once any has answered, the profile is remembered as having it and later
// page loads ask for everything at once instead of waiting for a first answer.
const PREMIUM_KEY = "ek.premium";
const profileId = () => (profile ? `${profile.profileId}:${profile.classId}` : "");
const hadPremium = () => localStorage.getItem(keyFor(PREMIUM_KEY)) === profileId();
// /user says so too, which spares a new device that first answer. Only a "yes" is used: a wrong one just ends in the
// usual 403 and fallback, while a wrong "no" would hide what was paid for.
let saidActive = false;
export const hintSubscription = (active: boolean) => void (saidActive = active);

/**
 * GET `path` unless this account already turned out to lack the subscription for it; then (or on that error) answer
 * with `fallback()`. Other errors still throw.
 */
export async function ekOr<T>(path: string, params: Params | undefined, fallback: () => Promise<T>): Promise<T> {
  // Claim the probe before any await, or every caller would get past this check at once.
  const seen = premiumOnly.get(path) ?? (saidActive || hadPremium() ? false : undefined);
  let settle: ((locked: boolean) => void) | undefined;
  if (seen === undefined) premiumOnly.set(path, new Promise<boolean>((r) => (settle = r)));
  const known = await seen;
  if (known) return fallback();
  try {
    const data = await ek<T>(path, params);
    if (settle) premiumOnly.set(path, false);
    settle?.(false);
    localStorage.setItem(keyFor(PREMIUM_KEY), profileId());
    return data;
  } catch (e) {
    const locked = isPremiumError(e);
    // Another error tells nothing about the subscription: let the next request find out.
    if (locked) {
      premiumOnly.set(path, true);
      localStorage.removeItem(keyFor(PREMIUM_KEY));
    } else if (settle) premiumOnly.delete(path);
    settle?.(locked);
    if (!locked) throw e;
    return fallback();
  }
}

// ---- Profile / study-year selection (sent as x-profile-id / x-class-id headers) ----

export interface ProfileIdentity {
  profileId: string;
  classId: number;
}

const PROFILE_KEY = "ek.profile";

// Read once: each tab keeps its own child or year. If tabs shared it, switching child in one would make the other ask (or
// apply for an absence) for a child it isn't showing. A new tab opens with the last one picked.
let profile: ProfileIdentity | null = (() => {
  try {
    return JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "null");
  } catch {
    return null;
  }
})();
export const getProfile = () => profile;

/** Select a profile (e.g. a previous study year). Pass null to return to the current one. */
export function setProfile(p: ProfileIdentity | null) {
  profile = p;
  if (p) localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  else localStorage.removeItem(PROFILE_KEY);
}

// ---- Requests ----

type Params = Record<string, string | number | boolean | undefined | (string | number)[]>;

export function apiUrl(path: string, params: Params = {}): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) v.forEach((x) => qs.append(k, String(x)));
    else qs.append(k, String(v));
  }
  const q = qs.toString();
  return `/api/ek${path}${q ? `?${q}` : ""}`;
}

function profileHeaders(): HeadersInit {
  const p = getProfile();
  return { ...embedHeaders(), ...(p ? { "x-profile-id": p.profileId, "x-class-id": String(p.classId) } : {}) };
}

// The proxy refreshes an expired access token on whichever request notices it, rotating the refresh token. If a burst
// of requests all noticed (a reopened tab refetching its whole restored cache), they would race to rotate the same
// token. So until one request has got an answer from E-klase in this page load, requests go one at a time. Unless the
// server's marker says the access token is still good: then nothing has to be refreshed and they all go at once.
/** Read at page load (functions/_eklase.ts sets it beside the access token). */
export const tokenFresh = typeof document !== "undefined" && /(^|; )ek_ok=1/.test(document.cookie);
let sessionOk = tokenFresh;
let leader: Promise<unknown> | null = null;

async function request(path: string, params?: Params, init?: RequestInit): Promise<Response> {
  if (sessionOk) return send(path, params, init);
  while (leader) await leader.catch(() => {});
  if (sessionOk) return send(path, params, init);
  const p = send(path, params, init);
  leader = p;
  try {
    const res = await p;
    sessionOk = true;
    return res;
  } catch (e) {
    // E-klase answered (e.g. 403 for a premium feature): the session is fine.
    if (e instanceof ApiError) sessionOk = true;
    throw e;
  } finally {
    leader = null;
  }
}

async function send(path: string, params?: Params, init?: RequestInit): Promise<Response> {
  const res = await fetch(apiUrl(path, params), { ...init, headers: { ...profileHeaders(), ...shareStatsHeaders(), ...init?.headers } });
  if (res.status === 401) throw new AuthError("Session expired");
  if (!res.ok) {
    let body: { message?: string; type?: string; code?: string } = {};
    try {
      body = await res.json();
    } catch {
      /* not JSON */
    }
    // The stored profile is gone (e.g. a school was removed): forget it so the next request uses the default (a parent
    // is asked to choose a child).
    if ([body.code, body.type].includes("ProfileNotAvailable") && getProfile()) {
      setProfile(null);
      location.reload();
    }
    throw new ApiError(res.status, body.message ?? `HTTP ${res.status}`, body.type, body.code);
  }
  return res;
}

/** GET one of the app's own endpoints (`/api<path>`, not the E-klase proxy) with the selected profile. Null on any failure. */
export async function appGet<T>(path: string, params: Record<string, string> = {}): Promise<T | null> {
  try {
    const res = await fetch(`/api${path}?${new URLSearchParams(params)}`, { headers: profileHeaders() });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** GET JSON. Empty bodies and literal `null` come back as null. `headers` go over the selected profile's. */
export async function ek<T>(path: string, params?: Params, headers?: Record<string, string>): Promise<T> {
  const res = await request(path, params, headers && { headers });
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

/**
 * Write JSON (`undefined`: no body). The proxy only lets a few paths through (functions/api/ek). Never retried: after a
 * network error, a timeout or a 5xx it's unknown whether E-klase acted on the request (see `isUncertain`).
 */
export async function ekWrite<T>(method: "POST" | "PUT" | "PATCH" | "DELETE", path: string, body: unknown, headers?: Record<string, string>): Promise<T | null> {
  const res = await request(path, {}, {
    method,
    headers: { ...(body !== undefined && { "Content-Type": "application/json" }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(45_000),
  });
  // A 2xx means it worked, even if the body isn't JSON.
  return res.json().catch(() => null) as Promise<T | null>;
}

/** True if a failed write may still have taken effect. */
export function isUncertain(e: unknown): boolean {
  if (e instanceof AuthError) return false;
  if (!(e instanceof ApiError)) return true;
  return e.type === "DuplicateAttempt" || e.status < 400 || e.status >= 500 || e.status === 408;
}

/** Upload one file as multipart/form-data, with progress (0–1). XHR, because fetch has no upload progress. */
export function ekUpload<T>(path: string, form: FormData, onProgress: (p: number) => void, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", apiUrl(path));
    xhr.timeout = 120_000;
    for (const [k, v] of new Headers(profileHeaders())) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onerror = xhr.ontimeout = () => reject(new TypeError("Upload failed"));
    xhr.onabort = () => reject(new DOMException("Aborted", "AbortError"));
    xhr.onload = () => {
      if (xhr.status === 401) return reject(new AuthError("Session expired"));
      let body: unknown = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        /* not JSON */
      }
      const err = body as { message?: string; type?: string; code?: string } | null;
      if (xhr.status < 200 || xhr.status >= 300) return reject(new ApiError(xhr.status, err?.message ?? `HTTP ${xhr.status}`, err?.type, err?.code));
      resolve(body as T);
    };
    signal?.addEventListener("abort", () => xhr.abort());
    xhr.send(form);
  });
}

/** GET a binary file (attachments, PDF reports) with its file name from Content-Disposition. */
export async function fetchFile(path: string, params?: Params, fallbackName = "fails", signal?: AbortSignal, headers?: Record<string, string>): Promise<{ blob: Blob; name: string }> {
  const res = await request(path, params, signal || headers ? { signal, headers } : undefined);
  const blob = await res.blob();
  const cd = res.headers.get("Content-Disposition") ?? "";
  const m = /filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i.exec(cd);
  return { blob, name: m ? decodeURIComponent(m[1] ?? m[2]) : fallbackName };
}

/** Hand a blob to the browser as a download. In Telegram use `saveFile`, which can fetch it again. */
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Telegram's webviews ignore blob downloads; Telegram saves a file itself, from a URL it fetches without our cookies.
 * The proxy gives a short-lived link to just this file (`x-link`). Null if this deployment can't make links.
 */
async function telegramSave(path: string, params: Params | undefined, name: string, headers?: Record<string, string>): Promise<boolean> {
  let link: { url: string; name?: string };
  try {
    link = (await (await request(path, params, { headers: { ...headers, "x-link": "1" } })).json()) as typeof link;
  } catch (e) {
    if (e instanceof ApiError && e.type === "LinksDisabled") return false;
    throw e;
  }
  await telegramDownload(link.url, link.name || name);
  return true;
}

/** Save a file the user already has as a blob (e.g. open in the viewer) under `name`. */
export async function saveFile(path: string, params: Params | undefined, blob: Blob, name: string) {
  if (canDownloadFiles() && (await telegramSave(path, params, name))) return;
  saveBlob(blob, name);
}

/** GET a binary file and hand it to the browser. */
export async function download(path: string, params?: Params, fallbackName = "fails", headers?: Record<string, string>) {
  if (canDownloadFiles() && (await telegramSave(path, params, fallbackName, headers))) return;
  const { blob, name } = await fetchFile(path, params, fallbackName, undefined, headers);
  saveBlob(blob, name);
}

/** Download an attachment ({id: guid, name}) from any rich-text block. */
export const downloadAttachment = (a: { id: string; name: string }) => download(`/attachments/${a.id}`, {}, a.name);

// ---- Auth ----

/** Returns true if the page is reloading to open another account than the one last used here. */
export async function login(username: string, password: string): Promise<boolean> {
  const res = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...embedHeaders() },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(res.status === 401 ? "Nepareizs lietotājvārds vai parole." : (body.error ?? "Neizdevās pieslēgties."));
  }
  const { account } = (await res.json().catch(() => ({}))) as { account?: string | null };
  const id = account ?? (await idFromUsername(username));
  if (id === currentAccount()) return false;
  // The chosen child or year and the cached answers are the previous account's.
  setProfile(null);
  await forgetCache();
  return openAccount(id);
}

/** Ends with a page load, so nothing of this account stays in memory. Throws (still signed in) if the server can't be reached. */
export async function logout() {
  setProfile(null);
  await forgetCache();
  const res = await fetch("/api/logout", { method: "POST", headers: embedHeaders() });
  if (!res.ok) throw new Error("Logout failed");
  rememberLoginOnlyForSignedOut();
  closeAccount();
}
