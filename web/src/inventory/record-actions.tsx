import { useState } from "react";
import { Button, Popover, Space, Modal } from "antd";
import { EditOutlined, DeleteOutlined, MoreOutlined } from "@ant-design/icons";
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
  const [open, setOpen] = useState(false);
  const [modal, context] = Modal.useModal();
  return (
    <div className="column-heading">
      İşlem
      {context}
      <Popover
        trigger="click"
        placement="bottomRight"
        open={open}
        onOpenChange={setOpen}
        title={row?.code ?? "İşlem"}
        content={
          row ? (
            <Space orientation="vertical">
              <Button
                disabled={busy}
                type="text"
                icon={<EditOutlined aria-hidden />}
                onClick={() => {
                  setOpen(false);
                  edit(row);
                }}
              >
                Düzenle
              </Button>
              <Button
                disabled={busy}
                type="text"
                danger
                icon={<DeleteOutlined aria-hidden />}
                onClick={() => {
                  setOpen(false);
                  modal.confirm({
                    title: "Kayıt silinsin mi?",
                    content: row.code + " · " + row.name,
                    okText: "Sil",
                    cancelText: "Vazgeç",
                    okButtonProps: { danger: true },
                    onOk: () => remove(row.id),
                  });
                }}
              >
                Sil
              </Button>
            </Space>
          ) : (
            <span>Önce işlem yapmak istediğiniz satırı seçin.</span>
          )
        }
      >
        <Button
          className="column-menu-trigger"
          aria-label="İşlem sütun menüsü"
          aria-expanded={open}
          size="small"
          type="text"
          icon={<MoreOutlined aria-hidden />}
        />
      </Popover>
    </div>
  );
}
