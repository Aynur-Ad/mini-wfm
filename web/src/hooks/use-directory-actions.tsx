import { MenuPopover } from "../responsive/menu-popover";
import { useRowSelection } from "./use-row-selection";
import { useId, useState } from "react";
import { useLocation } from "react-router-dom";
import { Button, Modal, Radio, Space } from "antd";
import type { TableColumnType } from "antd";
import { DeleteOutlined, EditOutlined, MoreOutlined } from "@ant-design/icons";
import { useLanguage, useTranslation } from "../i18n/language";

export function useDirectoryActions<T extends { id: number }>({
  rows,
  label,
  edit,
  remove,
  busy,
  confirmation,
}: {
  rows: T[];
  label: (row: T) => string;
  edit: (row: T) => void;
  remove: (id: number) => Promise<void>;
  busy: boolean;
  confirmation: string;
}) {
  const t = useTranslation();
  const en = useLanguage() === "en";
  const group = useId();
  const { key } = useLocation();
  const { selected, select, clearButton } = useRowSelection(rows);
  const [menu, setMenu] = useState<string>();
  const [modal, holder] = Modal.useModal();
  const open = menu === key;
  const column: TableColumnType<T> = {
    key: "actions",
    fixed: "right",
    align: "center",
    width: 128,
    title: (
      <div className="column-heading">
        {t("İşlemler")}
        <MenuPopover
          trigger="click"
          placement="bottomRight"
          open={open}
          onOpenChange={(visible) => setMenu(visible ? key : undefined)}
          title={selected ? label(selected) : t("İşlemler")}
          content={
            selected ? (
              <Space
                orientation="vertical"
                role="group"
                aria-label={label(selected)}
              >
                <Button
                  data-menu-exit
                  type="text"
                  disabled={busy}
                  icon={<EditOutlined aria-hidden />}
                  onClick={() => {
                    setMenu(undefined);
                    edit(selected);
                  }}
                >
                  {t("Düzenle")}
                </Button>
                <Button
                  data-menu-exit
                  type="text"
                  danger
                  disabled={busy}
                  icon={<DeleteOutlined aria-hidden />}
                  onClick={() => {
                    setMenu(undefined);
                    modal.confirm({
                      title: confirmation,
                      content: label(selected),
                      okText: t("Sil"),
                      cancelText: t("Vazgeç"),
                      okButtonProps: { danger: true },
                      onOk: () => remove(selected.id),
                    });
                  }}
                >
                  {t("Sil")}
                </Button>
              </Space>
            ) : (
              <span>
                {en
                  ? "Select a row first."
                  : "Önce işlem yapmak istediğiniz satırı seçin."}
              </span>
            )
          }
        >
          <Button
            size="small"
            type="text"
            className="column-menu-trigger"
            aria-label={t("{column} sütun menüsü", { column: t("İşlemler") })}
            aria-expanded={open}
            icon={<MoreOutlined aria-hidden />}
          />
        </MenuPopover>
      </div>
    ),
    render: (_, row) => (
      <Radio
        name={group}
        disabled={busy}
        checked={row.id === selected?.id}
        aria-label={en ? "Select " + label(row) : label(row) + " kaydını seç"}
        onChange={() => select(row.id)}
      />
    ),
  };
  return {
    column,
    holder,
    clearButton,
    selectedId: selected?.id,
    selectionLabel: selected ? label(selected) : undefined,
  };
}
