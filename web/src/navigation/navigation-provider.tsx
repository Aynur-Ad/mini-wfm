import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { NavigationContext } from "./navigation-context";
import { browserIndex, createViewStore } from "./navigation-state";
import type { VisitedPage } from "./navigation-state";

export function NavigationProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [value] = useState(() => ({
    views: createViewStore(),
    visited: new Map<string, VisitedPage>(),
  }));
  useEffect(() => {
    value.visited.set(location.key, {
      url: location.pathname + location.search + location.hash,
      index: browserIndex(),
      state: location.state,
    });
  }, [location, value]);
  return (
    <NavigationContext.Provider value={value}>
      {children}
    </NavigationContext.Provider>
  );
}
