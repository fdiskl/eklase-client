export class AuthError extends Error {}

export async function ek<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`/api/ek${path}${qs ? `?${qs}` : ""}`);
  if (res.status === 401) throw new AuthError("Not logged in");
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

export async function login(username: string, password: string) {
  const res = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) throw new Error(((await res.json()) as { error?: string }).error ?? `HTTP ${res.status}`);
}

export const logout = () => fetch("/api/logout", { method: "POST" });

// --- Partial response types (only fields we use) ---
export interface User {
  firstName: string;
  lastName: string;
  personTypeName: string;
  school: { name: string };
  class: { name: string };
  studyYear: { name: string };
}

export interface Evaluation {
  id: number;
  value: string;
  disciplineName: string;
  lesson: { date: string; type: { name: string } };
}

export interface DiaryDay {
  date: string;
  lessons: {
    lessonNumber: number;
    classJournalName: string;
    roomNumber?: string;
    lessonSubjects: { value: { text: string } }[];
    homeTasks: { task?: { text: string } }[];
  }[];
}
