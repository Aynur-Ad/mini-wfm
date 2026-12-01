import { useTranslation } from "../i18n/language";
import { Button, Result, Spin, message } from "antd";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useSession } from "../auth/use-session";
import { logoutSession } from "../auth/browser-session";

export function RequireSession() {
  const t = useTranslation();
  const location = useLocation();
  const { token, account } = useSession();
  if (!token) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname + location.search + location.hash }}
      />
    );
  }
  if (account.isPending)
    return (
      <main className="center-screen">
        <Spin aria-label={t("Oturum yükleniyor")} size="large" />
      </main>
    );
  if (account.isError) {
    return (
      <Result
        status="error"
        title={t("Oturum doğrulanamadı")}
        extra={[
          <Button
            key="retry"
            type="primary"
            onClick={() => void account.refetch()}
          >
            {t("Yeniden dene")}
          </Button>,
          <Button
            key="logout"
            onClick={() =>
              void logoutSession().catch(() => {
                void message.error(t("Çıkış yapılamadı. Tekrar deneyin."));
              })
            }
          >
            {t("Çıkış")}
          </Button>,
        ]}
      />
    );
  }
  return <Outlet />;
}
