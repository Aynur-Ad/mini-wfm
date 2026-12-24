import { getAccessToken, setAccessToken, sessionRevision } from "./session";
const headers = { "X-WFM-Session": "1" };
const logoutKey = "wfm-logout";
const legacyLogoutKey = "ekipera-logout";
let lastLogout: string | null = null;
let pending: Promise<string | null> | undefined;
export class SessionUnavailable extends Error {}
export async function withSessionLock<T>(work: () => Promise<T>): Promise<T> {
  const locks = navigator.locks;
  if (!locks) return work();
  // Açık eski sekmelerle aynı kilidi önce alarak yenilemeleri sıraya koy.
  return locks.request("ekipera-browser-session", () =>
    locks.request("wfm-browser-session", work),
  );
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
      const signal = String(Date.now()) + Math.random();
      localStorage.setItem(logoutKey, signal);
      localStorage.setItem(legacyLogoutKey, signal);
    } catch {
      /* Logout has already succeeded; storage only signals other tabs. */
    }
  });
}
window.addEventListener("storage", (event) => {
  if (event.key !== logoutKey && event.key !== legacyLogoutKey) return;
  if (!event.newValue || event.newValue === lastLogout) return;
  lastLogout = event.newValue;
  setAccessToken(null);
});
