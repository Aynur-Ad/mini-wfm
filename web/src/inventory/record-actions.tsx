import { MenuPopover } from "../responsive/menu-popover";
import { DeleteOutlined, EditOutlined, MoreOutlined } from "@ant-design/icons";
import { Button, Modal, Space } from "antd";
import { useState } from "react";
import { useTranslation } from "../i18n/language";
import type { Material, Warehouse } from "./api";
type Row = Warehouse | Material;
export function RecordActions({
  row,
  edit,
  remove,
  busy,
}: {
  row?: Row;
  edit: (row: Row) => void;
  remove: (id: number) => Promise<unknown>;
  busy: boolean;
}) {
  const t = useTranslation();
  const [open, setOpen] = useState(false);
  const [modal, context] = Modal.useModal();
  return (
    <div className="column-heading">
      {t("İşlem")}
      {context}
      <MenuPopover
        trigger="click"
        placement="bottomRight"
        open={open}
        onOpenChange={setOpen}
        title={row?.code ?? t("İşlem")}
        content={
          row ? (
            <Space orientation="vertical">
              <Button
                data-menu-exit
                disabled={busy}
                type="text"
                icon={<EditOutlined aria-hidden />}
                onClick={() => {
                  setOpen(false);
                  edit(row);
                }}
              >
                {t("Düzenle")}
              </Button>
              <Button
                data-menu-exit
                disabled={busy}
                type="text"
                danger
                icon={<DeleteOutlined aria-hidden />}
                onClick={() => {
                  setOpen(false);
                  modal.confirm({
                    title: t("Kayıt silinsin mi?"),
                    content: row.code + " · " + row.name,
                    okText: t("Sil"),
                    cancelText: t("Vazgeç"),
                    okButtonProps: { danger: true },
                    onOk: () => remove(row.id),
                  });
                }}
              >
                {t("Sil")}
              </Button>
            </Space>
          ) : (
            <span>{t("Önce işlem yapmak istediğiniz satırı seçin.")}</span>
          )
        }
      >
        <Button
          className="column-menu-trigger"
          aria-label={t("İşlem sütun menüsü")}
          aria-expanded={open}
          size="small"
          type="text"
          icon={<MoreOutlined aria-hidden />}
        />
      </MenuPopover>
    </div>
  );
}
