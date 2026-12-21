import { useLayoutEffect } from "react";
// A conditionally mounted dialog can disappear before the exit animation finishes.
export function useReturnFocus(open = true) {
  useLayoutEffect(() => {
    if (!open) return;
    const trigger = document.activeElement;
    return () => {
      if (!(trigger instanceof HTMLElement) || trigger === document.body)
        return;
      requestAnimationFrame(() => {
        if (
          trigger.isConnected &&
          (document.activeElement === document.body || !document.activeElement)
        )
          trigger.focus({ preventScroll: true });
      });
    };
  }, [open]);
}
