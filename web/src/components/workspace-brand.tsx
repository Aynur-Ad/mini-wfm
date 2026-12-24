import { brand } from "../brand";
import { useTranslation } from "../i18n/language";

export function WorkspaceBrand({ compact = false }: { compact?: boolean }) {
  const t = useTranslation();
  return (
    <span
      className="workspace-brand"
      aria-label={compact ? brand.name : undefined}
    >
      <img
        src={import.meta.env.BASE_URL + brand.icon}
        alt=""
        width={36}
        height={36}
      />
      {!compact && (
        <span className="brand-wordmark">
          <strong>{brand.name}</strong>
          <small>{t("İş gücü ve ekip yönetimi")}</small>
        </span>
      )}
    </span>
  );
}
