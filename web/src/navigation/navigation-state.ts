export interface ReturnInfo {
  key: string;
  url: string;
  index?: number;
  views: Record<string, string>;
}
export interface VisitedPage {
  url: string;
  index?: number;
  state: unknown;
}
export function readReturnInfo(state: unknown): ReturnInfo | undefined {
  if (!state || typeof state !== "object") return;
  // Önceden açılmış sayfaların geçmişini aynı doğrulamadan geçir.
  const info = "wfmReturn" in state
    ? state.wfmReturn
    : "ekiperaReturn" in state
      ? state.ekiperaReturn
      : undefined;
  if (
    !info ||
    typeof info !== "object" ||
    !("key" in info) ||
    typeof info.key !== "string" ||
    !("url" in info) ||
    typeof info.url !== "string" ||
    !/^\/(?![/\\])/.test(info.url) ||
    !("views" in info) ||
    !info.views ||
    typeof info.views !== "object"
  )
    return;
  if (!Object.values(info.views).every((value) => typeof value === "string"))
    return;
  if (
    "index" in info &&
    info.index !== undefined &&
    (!Number.isInteger(info.index) || typeof info.index !== "number")
  )
    return;
  return info as ReturnInfo;
}
export function pageScope(pathname: string) {
  return "/" + pathname.split("/").filter(Boolean)[0];
}
export function browserIndex(): number | undefined {
  const index: unknown = window.history.state?.idx;
  return typeof index === "number" ? index : undefined;
}
export function createViewStore() {
  const values = new Map<string, unknown>(),
    listeners = new Set<() => void>();
  return {
    read<T>(key: string, initial: T): T {
      if (!values.has(key)) values.set(key, initial);
      return values.get(key) as T;
    },
    write<T>(key: string, initial: T, update: T | ((current: T) => T)) {
      const current = this.read(key, initial);
      const next =
        typeof update === "function"
          ? (update as (current: T) => T)(current)
          : update;
      values.set(key, next);
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
