import { Alert } from "antd";
import { useSearchParams } from "react-router-dom";
import { PageHeader } from "../../components/page-header";
import { useTranslation } from "../../i18n/language";
export function LeavesPlaceholder() {
  const t = useTranslation(),
    [params] = useSearchParams();
  return (
    <section>
      <PageHeader title={t("İzin işlemleri")} back="home" />
      <Alert
        type="info"
        showIcon
        title={t("İzin modülü henüz kullanıma açılmadı.")}
        description={t(
          "İzin göstergeleri şu aşamada 0 olarak gösterilir. İzin modülü MWFM-64 ve devamındaki görevlerde tamamlanacak.",
        )}
      />
      <p>
        {params.get("status") === "PENDING"
          ? t("Bekleyen izin")
          : t("Bugün izinli")}
      </p>
    </section>
  );
}
