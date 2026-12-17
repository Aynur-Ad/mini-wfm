import "./inventory.css";
import { Form, InputNumber, Tooltip, Empty, Button } from "antd";
import {
  CheckCircleOutlined,
  MinusCircleOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import { unitLabels } from "./api";
import { quantityError, maximumQuantity } from "./policy";
export function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={
        "inventory-badge " +
        (active ? "inventory-badge--success" : "inventory-badge--quiet")
      }
    >
      {active ? (
        <CheckCircleOutlined aria-hidden />
      ) : (
        <MinusCircleOutlined aria-hidden />
      )}
      {active ? "Aktif" : "Pasif"}
    </span>
  );
}
export function StockBadge({ quantity }: { quantity: number }) {
  return (
    <span
      className={
        "inventory-badge " +
        (quantity > 0 ? "inventory-badge--success" : "inventory-badge--danger")
      }
    >
      {quantity > 0 ? (
        <CheckCircleOutlined aria-hidden />
      ) : (
        <MinusCircleOutlined aria-hidden />
      )}
      {quantity > 0 ? "Stok mevcut" : "Tükendi"}
    </span>
  );
}
export function Truncate({ text }: { text?: string | null }) {
  return (
    <Tooltip title={text || undefined}>
      <span className="inventory-truncate">{text || "—"}</span>
    </Tooltip>
  );
}
export function InventoryEmpty({
  text = "Kayıt bulunamadı.",
}: {
  text?: string;
}) {
  return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={text} />;
}
export function Refresh({
  loading,
  onClick,
  label = "Yenile",
}: {
  loading: boolean;
  onClick: () => void;
  label?: string;
}) {
  return (
    <Button
      aria-label={label}
      icon={<ReloadOutlined aria-hidden />}
      loading={loading}
      onClick={onClick}
    >
      Yenile
    </Button>
  );
}
export function QuantityField({
  name = "quantity",
  materialName = "materialId",
  materials,
  available,
}: {
  name?: string | (string | number)[];
  materialName?: string | (string | number)[];
  materials?: { id: number; unit: string }[];
  available?: number;
}) {
  return (
    <Form.Item noStyle shouldUpdate>
      {({ getFieldValue }) => {
        const unit = materials?.find(
          (m) => m.id === getFieldValue(materialName),
        )?.unit;
        return (
          <Form.Item
            name={name}
            label="Miktar"
            rules={[
              { required: true, message: "Miktar girin." },
              {
                validator: async (_, value: unknown) => {
                  if (value == null) return;
                  const error = quantityError(value, unit, available);
                  if (error) throw new Error(error);
                },
              },
            ]}
          >
            <InputNumber
              style={{ width: "100%" }}
              min={unit === "PIECE" ? 1 : 0.01}
              max={Math.min(maximumQuantity, available ?? maximumQuantity)}
              precision={unit === "PIECE" ? 0 : 2}
              step={unit === "PIECE" ? 1 : 0.01}
              suffix={unitLabels[unit ?? ""]}
              placeholder="Miktar girin"
            />
          </Form.Item>
        );
      }}
    </Form.Item>
  );
}
