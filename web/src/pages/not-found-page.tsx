import { useTranslation } from "../i18n/language";
import { Result } from "antd";
import { PageHeader } from "../components/page-header";
export function NotFoundPage() {
  const t = useTranslation();
  return (
    <section>
      <PageHeader title={t("Aradığınız sayfa bulunamadı.")} back="home" />
      <Result status="404" title="404" />
    </section>
  );
}
