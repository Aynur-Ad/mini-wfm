import { Popover } from "antd";
import type { PopoverProps } from "antd";
import { useId, useRef, useEffect } from "react";
const interactive =
  'button:not(:disabled),input:not(:disabled):not([type=hidden]),a[href],[tabindex="0"]';
export function MenuPopover({
  open,
  onOpenChange,
  content,
  children,
  ...rest
}: PopoverProps) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement | null>(null);
  function restore() {
    if (trigger.current?.isConnected)
      trigger.current.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      const panel = document.getElementById(id);
      if (panel)
        (panel.querySelector<HTMLElement>(interactive) ?? panel).focus({
          preventScroll: true,
        });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, id]);
  return (
    <Popover
      {...rest}
      open={open}
      onOpenChange={onOpenChange}
      destroyOnHidden
      content={
        <div
          id={id}
          tabIndex={-1}
          className="keyboard-panel"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              if (
                event.target instanceof Element &&
                event.target.closest(".ant-picker-open,.ant-select-open")
              )
                return;
              event.preventDefault();
              event.stopPropagation();
              onOpenChange?.(false);
              restore();
            } else if (event.key === "Tab") {
              const items = Array.from(
                event.currentTarget.querySelectorAll<HTMLElement>(interactive),
              ).filter((node) => node.tabIndex >= 0);
              if (
                !items.length ||
                event.target ===
                  (event.shiftKey ? items[0] : items[items.length - 1])
              ) {
                event.preventDefault();
                onOpenChange?.(false);
                restore();
              }
            }
          }}
          onClickCapture={(event) => {
            // Restore the trigger before an action opens a dialog, so it can return there.
            if (
              event.target instanceof Element &&
              event.target.closest("button[data-menu-exit]")
            )
              restore();
          }}
        >
          {typeof content === "function" ? content() : content}
        </div>
      }
    >
      <span
        className="menu-anchor"
        ref={(node) => {
          trigger.current = node?.querySelector("button") ?? null;
        }}
      >
        {children}
      </span>
    </Popover>
  );
}
