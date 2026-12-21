import { useEffect, useState } from "react";
import { Button } from "antd";
import { CloseOutlined } from "@ant-design/icons";
import { useLocation } from "react-router-dom";
import { useTranslation } from "../i18n/language";

const controls = [
  "a",
  "button",
  "input",
  "textarea",
  "select",
  "label",
  "summary",
  "[contenteditable=true]",
  "[role=button]",
  "[role=menu]",
  "[role=dialog]",
  "[role=combobox]",
  ".ant-radio-wrapper",
  ".ant-popover",
  ".ant-dropdown",
  ".ant-select",
  ".ant-picker",
  ".ant-picker-dropdown",
  ".ant-select-dropdown",
  ".ant-modal-root",
  ".ant-drawer",
].join(",");

export function useRowSelection<T extends { id: number }>(rows: readonly T[]) {
  const { key } = useLocation();
  const t = useTranslation();
  const [selection, setSelection] = useState<{ key: string; id: number }>();
  const selected =
    selection?.key === key
      ? rows.find((row) => row.id === selection.id)
      : undefined;
  useEffect(() => {
    if (!selected) return;
    function dismiss(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element) || target.closest(controls)) return;
      if (window.getSelection()?.isCollapsed === false) return;
      setSelection(undefined);
    }
    document.addEventListener("click", dismiss, true);
    return () => document.removeEventListener("click", dismiss, true);
  }, [selected]);
  return {
    selected,
    select: (id: number) => setSelection({ key, id }),
    clearButton: selected ? (
      <Button
        className="clear-selection"
        icon={<CloseOutlined aria-hidden />}
        onClick={() => setSelection(undefined)}
      >
        {t("Seçimi temizle")}
      </Button>
    ) : null,
  };
}
