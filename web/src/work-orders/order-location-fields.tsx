import { useGeocode } from "../hooks/use-geocode";
import { SearchOutlined } from "@ant-design/icons";
import { roundPoint } from "../utils/location";
import { lazy, Suspense, useState } from "react";
import { Alert, AutoComplete, Button, Form, Input, Spin } from "antd";
import { useTranslation } from "../i18n/language";
import { isTurkeyPoint } from "../utils/location";
import type { GeoPoint } from "../utils/location";
import type { Priority } from "./work-orders";
import "./order-location-fields.css";

const LocationMap = lazy(() =>
  import("../components/map/location-picker-map").then((module) => ({
    default: module.LocationPickerMap,
  })),
);

function LocationControl({
  value,
  onChange,
  disabled,
}: {
  value?: GeoPoint | null;
  onChange?: (point: GeoPoint | null) => void;
  disabled: boolean;
}) {
  const t = useTranslation();
  const form = Form.useFormInstance();
  const priority = Form.useWatch<Priority>("priority", form) ?? "MEDIUM";
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState<GeoPoint | null>(null);
  const results = useGeocode(search, !disabled);
  const loading = results.isDebouncing || results.isFetching;
  const options =
    results.data?.results.map((result, index) => ({
      value: String(index),
      label: result.label,
    })) ?? [];
  const choices = options.length
    ? options
    : loading
      ? [{ value: "loading", label: t("Adres aranıyor…"), disabled: true }]
      : results.data
        ? [{ value: "empty", label: t("Adres bulunamadı."), disabled: true }]
        : [];
  function selectResult(value: string) {
    const result = results.data?.results[Number(value)];
    if (!result || disabled) return;
    const point = roundPoint(result.location);
    form.setFieldValue("address", result.label.slice(0, 300));
    onChange?.(point);
    setFocus(point);
    setSearch("");
    setOpen(false);
  }
  function setPoint(point: GeoPoint | null) {
    if (disabled) return;
    setFocus(null);
    setSearch("");
    setOpen(false);
    form.setFieldValue("address", null);
    onChange?.(point);
  }
  return (
    <div className="order-location-control">
      <AutoComplete
        className="order-address-search"
        value={search}
        options={choices}
        open={open && choices.length > 0 && !disabled}
        onOpenChange={setOpen}
        onChange={(value) => {
          setSearch(value);
          setOpen(true);
        }}
        onSelect={selectResult}
        disabled={disabled}
        allowClear
      >
        <Input
          aria-label={t("Adres ara")}
          maxLength={200}
          prefix={<SearchOutlined aria-hidden />}
          placeholder={t("En az 3 karakter yazın.")}
        />
      </AutoComplete>
      {results.isError && (
        <Alert type="warning" showIcon title={t("Adres araması yapılamadı.")} />
      )}
      <p>{t("Haritaya tıklayın veya pini sürükleyin.")}</p>
      <div className="order-location-select-map">
        <Suspense fallback={<Spin />}>
          <LocationMap
            value={value ?? null}
            focus={focus}
            priority={priority}
            disabled={disabled}
            onChange={setPoint}
          />
        </Suspense>
      </div>
      <div className="order-location-tools">
        <span>
          {value
            ? `${t("Enlem")}: ${value.lat.toFixed(6)} · ${t("Boylam")}: ${value.lng.toFixed(6)}`
            : "—"}
        </span>
        {value && (
          <Button
            size="small"
            disabled={disabled}
            onClick={() => setPoint(null)}
          >
            {t("Konumu kaldır")}
          </Button>
        )}
      </div>
    </div>
  );
}

export function OrderLocationFields({ disabled }: { disabled: boolean }) {
  const t = useTranslation();
  return (
    <section className="order-location-fields">
      <Form.Item
        name="location"
        label={t("Konum")}
        rules={[
          {
            validator: (_, value: GeoPoint | null | undefined) =>
              !value || isTurkeyPoint(value)
                ? Promise.resolve()
                : Promise.reject(
                    new Error(t("Konum Türkiye sınırları dışında")),
                  ),
          },
        ]}
      >
        <LocationControl disabled={disabled} />
      </Form.Item>
      <Form.Item name="address" label={t("Adres")} rules={[{ max: 300 }]}>
        <Input maxLength={300} placeholder={t("İsteğe bağlı adres")} />
      </Form.Item>
    </section>
  );
}
