// Access tokens stay in memory. Only the server's HttpOnly cookie persists a session.
const tokenKey = "mini-wfm.access-token";
const sessionChange = "mini-wfm:session-change";
export interface BrowserSessionInfo {
  rememberMe: boolean;
  expiresAt?: string;
}
let info: BrowserSessionInfo | null = null;
export function getBrowserSessionInfo() {
  return info;
}
let accessToken: string | null = null;
let revision = 0;
export function getAccessToken() {
  return accessToken;
}
export function sessionRevision() {
  return revision;
}
export function setAccessToken(
  token: string | null,
  details?: BrowserSessionInfo,
) {
  window.localStorage.removeItem(tokenKey);
  window.sessionStorage.removeItem(tokenKey);
  accessToken = token;
  info = token ? (details ?? null) : null;
  revision++;
  window.dispatchEvent(new Event(sessionChange));
}
export function subscribeToSession(listener: () => void) {
  window.addEventListener(sessionChange, listener);
  return () => window.removeEventListener(sessionChange, listener);
}
