import { createContext } from "react";
import type { createViewStore, VisitedPage } from "./navigation-state";
export const NavigationContext = createContext<{
  views: ReturnType<typeof createViewStore>;
  visited: Map<string, VisitedPage>;
} | null>(null);
