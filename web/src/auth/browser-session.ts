import { getAccessToken, setAccessToken, sessionRevision } from "./session";
const headers = { "X-Ekipera-Session": "1" };
let pending: Promise<string | null> | undefined;
export class SessionUnavailable extends Error {}
export async function withSessionLock<T>(work: () => Promise<T>): Promise<T> {
  return navigator.locks
    ? navigator.locks.request("ekipera-browser-session", work)
    : work();
}
export function refreshSession(): Promise<string | null> {
  if (pending) return pending;
  const revision = sessionRevision();
  pending = withSessionLock(async () => {
    const response = await fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "same-origin",
      signal: AbortSignal.timeout(15000),
      headers,
    });
    if (response.status === 401) {
      if (revision === sessionRevision()) setAccessToken(null);
      return null;
    }
    if (!response.ok)
      throw new SessionUnavailable("Oturum servisine ulaşılamadı");
    const data: unknown = await response.json();
    if (
      !data ||
      typeof data !== "object" ||
      !("accessToken" in data) ||
      typeof data.accessToken !== "string"
    )
      throw new SessionUnavailable("Oturum yanıtı geçersiz");
    if (revision === sessionRevision())
      setAccessToken(data.accessToken, {
        rememberMe: "rememberMe" in data && data.rememberMe === true,
        expiresAt:
          "sessionExpiresAt" in data &&
          typeof data.sessionExpiresAt === "string"
            ? data.sessionExpiresAt
            : undefined,
      });
    return getAccessToken();
  }).finally(() => {
    pending = undefined;
  });
  return pending;
}
export async function logoutSession() {
  await withSessionLock(async () => {
    const response = await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      signal: AbortSignal.timeout(15000),
      headers,
    });
    if (!response.ok) throw new SessionUnavailable("Çıkış yapılamadı");
    setAccessToken(null);
    // No credentials in storage. This event only tells other tabs to clear their in-memory token.
    try {
      localStorage.setItem(
        "ekipera-logout",
        String(Date.now()) + Math.random(),
      );
    } catch {
      /* Logout has already succeeded; storage only signals other tabs. */
    }
  });
}
window.addEventListener("storage", (event) => {
  if (event.key === "ekipera-logout") setAccessToken(null);
});
