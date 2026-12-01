import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Button, Result, Spin } from "antd";
import { refreshSession } from "../auth/browser-session";
import { useTranslation } from "../i18n/language";
export function SessionBootstrap({ children }: { children: ReactNode }) {
  const t = useTranslation();
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    refreshSession()
      .then(() => {
        if (active) setState("ready");
      })
      .catch(() => {
        if (active) setState("error");
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  if (state === "error")
    return (
      <Result
        status="error"
        title={t("Oturum doğrulanamadı")}
        extra={
          <Button
            onClick={() => {
              setState("loading");
              setAttempt((old) => old + 1);
            }}
          >
            {t("Yeniden dene")}
          </Button>
        }
      />
    );
  if (state === "loading")
    return (
      <main className="center-screen">
        <Spin size="large" aria-label={t("Oturum yükleniyor")} />
      </main>
    );
  return children;
}
