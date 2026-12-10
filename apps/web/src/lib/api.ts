export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

let accessToken: string | null = null;
let refreshPromise: Promise<boolean> | null = null;

export type ApiError = Error & { status: number; requestId?: string; details?: { currentTask?: Task } };
export type Task = { id: string; projectId: string; title: string; description: string | null; status: "TODO" | "IN_PROGRESS" | "DONE"; assigneeId: string | null; dueDate: string | null; version: number };
export type Project = { id: string; name: string; description: string | null; status: string };
export type Session = { user: { id: string; email: string; isPlatformAdmin: boolean }; orgId: string | null; role: "OWNER" | "PROJECT_MANAGER" | "MEMBER" | "AUDITOR" | null };

function errorFrom(body: { error?: { message?: string; requestId?: string; details?: ApiError["details"] } }, status: number) {
  const error = new Error(body.error?.message ?? "Request failed") as ApiError;
  error.status = status; error.requestId = body.error?.requestId; error.details = body.error?.details; return error;
}

async function refresh() {
  if (!refreshPromise) refreshPromise = fetch(`${API_URL}/api/v1/auth/refresh`, { method: "POST", credentials: "include" }).then(async (response) => {
    if (!response.ok) { accessToken = null; return false; }
    accessToken = (await response.json()).accessToken; return true;
  }).catch(() => { accessToken = null; return false; }).finally(() => { refreshPromise = null; });
  return refreshPromise;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(init.headers); headers.set("Content-Type", "application/json");
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  const response = await fetch(`${API_URL}${path}`, { ...init, headers, credentials: "include" });
  const isAuthRequest = path.includes("/auth/login") || path.includes("/auth/refresh");
  if (response.status === 401 && retry && !isAuthRequest) { if (await refresh()) return apiFetch<T>(path, init, false); window.location.assign("/login"); }
  if (!response.ok) { const body = await response.json().catch(() => ({})); throw errorFrom(body, response.status); }
  return response.status === 204 ? (undefined as T) : response.json();
}

export async function restoreSession() {
  try {
    if (!(await refresh())) return null;
    return await apiFetch<Session>("/api/v1/me", {}, false);
  } catch {
    accessToken = null;
    return null;
  }
}
export function setAccessToken(token: string | null) { accessToken = token; }
export async function logout() { await apiFetch<void>("/api/v1/auth/logout", { method: "POST" }, false); accessToken = null; }
