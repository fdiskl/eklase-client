// Thin client for the Worker proxy at /api/ek/* (which forwards to https://my.e-klase.lv/family/api).
// See docs/API.md for every endpoint and its response shape.

export class AuthError extends Error {}

/** Error from the E-klase API. `status` is the HTTP status, `type` the API's error type if present. */
export class ApiError extends Error {
  constructor(public status: number, message: string, public type?: string) {
    super(message);
  }
}

// ---- Profile / study-year selection (sent as x-profile-id / x-class-id headers) ----

export interface ProfileIdentity {
  profileId: string;
  classId: number;
}

const PROFILE_KEY = "ek.profile";

export function getProfile(): ProfileIdentity | null {
  try {
    return JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "null");
  } catch {
    return null;
  }
}

/** Select a profile (e.g. a previous study year). Pass null to return to the current one. */
export function setProfile(p: ProfileIdentity | null) {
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
  return p ? { "x-profile-id": p.profileId, "x-class-id": String(p.classId) } : {};
}

async function request(path: string, params?: Params): Promise<Response> {
  const res = await fetch(apiUrl(path, params), { headers: profileHeaders() });
  if (res.status === 401) throw new AuthError("Session expired");
  if (!res.ok) {
    let body: { message?: string; type?: string } = {};
    try {
      body = await res.json();
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, body.message ?? `HTTP ${res.status}`, body.type);
  }
  return res;
}

/** GET JSON. Empty bodies and literal `null` come back as null. */
export async function ek<T>(path: string, params?: Params): Promise<T> {
  const res = await request(path, params);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

/** GET a binary file (attachments, PDF reports) and hand it to the browser. */
export async function download(path: string, params?: Params, fallbackName = "fails") {
  const res = await request(path, params);
  const blob = await res.blob();
  const cd = res.headers.get("Content-Disposition") ?? "";
  const m = /filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i.exec(cd);
  const name = m ? decodeURIComponent(m[1] ?? m[2]) : fallbackName;
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Download an attachment ({id: guid, name}) from any rich-text block. */
export const downloadAttachment = (a: { id: string; name: string }) => download(`/attachments/${a.id}`, {}, a.name);

// ---- Auth ----

export async function login(username: string, password: string) {
  const res = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(res.status === 401 ? "Nepareizs lietotājvārds vai parole." : (body.error ?? "Neizdevās pieslēgties."));
  }
}

export async function logout() {
  setProfile(null);
  await fetch("/api/logout", { method: "POST" });
}
