import { useEffect, useState, useSyncExternalStore } from "react";
function subscribe(listener: () => void) {
  document.addEventListener("visibilitychange", listener);
  return () => document.removeEventListener("visibilitychange", listener);
}
const snapshot = () => document.visibilityState === "visible";
export function usePageVisible() {
  return useSyncExternalStore(subscribe, snapshot);
}
// Refresh relative ages even if a network request fails. Hidden/closed views do no work.
export function useVisibleClock(enabled: boolean) {
  const visible = usePageVisible();
  const active = enabled && visible;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active) return;
    const update = () => setNow(Date.now());
    const initial = window.setTimeout(update, 0);
    const timer = window.setInterval(update, 10_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [active]);
  return { active, now };
}
