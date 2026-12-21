import {
  CheckCircleOutlined,
  MinusCircleOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import { Alert, Button, Empty, Form, InputNumber, Tooltip } from "antd";
import { apiErrorMessage } from "../api/http";
import { useTranslation } from "../i18n/language";
import "./inventory.css";
import { useInventoryLabels } from "./labels";
import { maximumQuantity, quantityError } from "./policy";
export function StatusBadge({ active }: { active: boolean }) {
  const t = useTranslation();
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
      {active ? t("Aktif") : t("Pasif")}
    </span>
  );
}
export function StockBadge({ quantity }: { quantity: number }) {
  const t = useTranslation();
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
      {quantity > 0 ? t("Stok mevcut") : t("Tükendi")}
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
export function InventoryEmpty({ text }: { text?: string }) {
  const t = useTranslation();
  return (
    <Empty
      image={Empty.PRESENTED_IMAGE_SIMPLE}
      description={text ?? t("Kayıt bulunamadı.")}
    />
  );
}
export function Refresh({
  loading,
  onClick,
  label,
}: {
  loading: boolean;
  onClick: () => void;
  label?: string;
}) {
  const t = useTranslation();
  return (
    <Button
      aria-label={label ?? t("Yenile")}
      icon={<ReloadOutlined aria-hidden />}
      loading={loading}
      onClick={onClick}
    >
      {t("Yenile")}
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
  const t = useTranslation();
  const { unitLabels } = useInventoryLabels();
  return (
    <Form.Item noStyle shouldUpdate>
      {({ getFieldValue }) => {
        const unit = materials?.find(
          (m) => m.id === getFieldValue(materialName),
        )?.unit;
        return (
          <Form.Item
            name={name}
            label={t("Miktar")}
            rules={[
              { required: true, message: t("Miktar girin.") },
              {
                validator: async (_, value: unknown) => {
                  if (value == null) return;
                  const error = quantityError(value, unit, available);
                  if (error) throw new Error(t(error));
                },
              },
            ]}
          >
            <InputNumber
              style={{ width: "100%" }}
              min={unit === "PIECE" ? 1 : 0.01}
              max={maximumQuantity}
              precision={unit === "PIECE" ? 0 : 2}
              step={unit === "PIECE" ? 1 : 0.01}
              suffix={unitLabels[unit ?? ""]}
              placeholder={t("Miktar girin")}
            />
          </Form.Item>
        );
      }}
    </Form.Item>
  );
}
export function InventoryError({ error }: { error: unknown }) {
  return error ? (
    <Alert showIcon type="error" title={apiErrorMessage(error)} />
  ) : null;
}
