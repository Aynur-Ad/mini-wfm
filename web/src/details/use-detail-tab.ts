import { useSearchParams, useLocation } from "react-router-dom";
import { useLanguage } from "../i18n/language";
export function useLabels() {
  const en = useLanguage() === "en";
  return (tr: string, english: string) => (en ? english : tr);
}
export function useDetailTab(keys: string[]) {
  const [params, set] = useSearchParams(),
    location = useLocation();
  const requested = params.get("tab") || "overview";
  const active = keys.includes(requested) ? requested : "overview";
  function select(key: string) {
    const next = new URLSearchParams(params);
    if (key === "overview") next.delete("tab");
    else next.set("tab", key);
    set(next, {
      replace: true,
      state: location.state,
      preventScrollReset: true,
    });
  }
  return { active, select };
}
