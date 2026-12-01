import { useContext } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { NavigateOptions } from "react-router-dom";
import { NavigationContext } from "./navigation-context";
import { browserIndex, pageScope, readReturnInfo } from "./navigation-state";
import type { ReturnInfo } from "./navigation-state";

export function useReturnInfo(): ReturnInfo {
  const location = useLocation(),
    previous = readReturnInfo(location.state);
  const scope = pageScope(location.pathname);
  return {
    key: location.key,
    url: location.pathname + location.search + location.hash,
    index: browserIndex(),
    views: {
      ...previous?.views,
      [scope]: previous?.views[scope] ?? location.key,
    },
  };
}
export function useReturnNavigate() {
  const navigate = useNavigate(),
    info = useReturnInfo();
  return (to: string, options?: NavigateOptions) =>
    navigate(to, {
      ...options,
      state: {
        ...(options?.state && typeof options.state === "object"
          ? options.state
          : {}),
        ekiperaReturn: info,
      },
    });
}
export function useSmartBack() {
  const location = useLocation(),
    navigate = useNavigate(),
    context = useContext(NavigationContext);
  const origin = readReturnInfo(location.state);
  const page = origin ? context?.visited.get(origin.key) : undefined;
  const canGoBack = Boolean(page && page.url === origin?.url);
  return {
    canGoBack,
    back: () => {
      if (!canGoBack || !origin || !page) {
        void navigate("/dashboard", { replace: true });
        return;
      }
      const index = browserIndex();
      if (origin.index === undefined || index === origin.index + 1)
        void navigate(-1);
      else void navigate(page.url, { replace: true, state: page.state });
    },
  };
}
