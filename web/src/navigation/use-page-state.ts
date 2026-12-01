import { useContext, useState, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import { NavigationContext } from "./navigation-context";
import { createViewStore, pageScope, readReturnInfo } from "./navigation-state";

export function usePageState<T>(
  name: string,
  initial: T,
): [T, (update: T | ((current: T) => T)) => void] {
  const location = useLocation(),
    context = useContext(NavigationContext);
  const [local] = useState(createViewStore);
  const store = context?.views ?? local,
    scope = pageScope(location.pathname);
  const key = context
    ? scope +
      ":" +
      (readReturnInfo(location.state)?.views[scope] ?? location.key) +
      ":" +
      name
    : name;
  const state = useSyncExternalStore(store.subscribe, () =>
    store.read(key, initial),
  );
  return [state, (update) => store.write(key, initial, update)];
}
