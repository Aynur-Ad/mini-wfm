import { withSessionLock } from "../auth/browser-session";
import { LoginWelcomePanel } from "../components/login-welcome-panel";
import { LanguageSelect } from "../i18n/language-select";
import { useTranslation } from "../i18n/language";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Checkbox, Form, Input, Modal } from "antd";
import {
  ArrowRightOutlined,
  EyeOutlined,
  EyeInvisibleOutlined,
  LockOutlined,
  UserOutlined,
  SunOutlined,
  MoonOutlined,
} from "@ant-design/icons";
import { Navigate, useLocation } from "react-router-dom";
import { apiErrorMessage, http } from "../api/http";
import { setAccessToken } from "../auth/session";
import { accountKey, useAccessToken } from "../auth/use-session";
import type { Account } from "../auth/use-session";

import { toggleTheme, useDarkMode } from "../theme";

interface Credentials {
  remember?: boolean;
  username: string;
  password: string;
}
interface LoginResponse {
  accessToken: string;
  rememberMe?: boolean;
  sessionExpiresAt?: string;
  user: Account;
}

export function LoginPage() {
  const t = useTranslation();
  const dark = useDarkMode();
  const [help, setHelp] = useState(false);
  const token = useAccessToken();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const from: unknown = location.state?.from;
  const destination =
    typeof from === "string" &&
    from.startsWith("/") &&
    !from.startsWith("//") &&
    !from.startsWith("/\\") &&
    !/^\/login(?:[/?#]|$)/.test(from)
      ? from
      : "/dashboard";

  if (token) return <Navigate to={destination} replace />;

  async function login({ remember = false, ...credentials }: Credentials) {
    if (pending) return;
    setError("");
    setPending(true);
    try {
      const { data } = await withSessionLock(() =>
        http.post<LoginResponse>("/auth/login", {
          ...credentials,
          rememberMe: remember,
        }),
      );
      await queryClient.cancelQueries();
      queryClient.clear();
      queryClient.setQueryData(accountKey(data.accessToken), data.user);
      setAccessToken(data.accessToken, {
        rememberMe: data.rememberMe ?? remember,
        expiresAt: data.sessionExpiresAt,
      });
    } catch (failure) {
      setError(
        apiErrorMessage(
          failure,
          t("Giriş yapılamadı. Bağlantıyı kontrol edip tekrar deneyin."),
        ),
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="login-screen">
      <LoginWelcomePanel />
      <section className="login-content">
        <div className="login-preferences">
          <Button
            type="text"
            title={t(dark ? "Aydınlık moda geç" : "Karanlık moda geç")}
            aria-label={t(dark ? "Aydınlık moda geç" : "Karanlık moda geç")}
            icon={dark ? <SunOutlined /> : <MoonOutlined />}
            onClick={toggleTheme}
          />
          <LanguageSelect />
        </div>
        <div className="login-form">
          <div className="login-form-heading">
            <h1>{t("Giriş yap")}</h1>
          </div>
          <p className="login-guidance">
            {t("Çalışma alanınıza erişmek için hesabınızla giriş yapın.")}
          </p>
          {error && (
            <Alert
              role="alert"
              type="error"
              showIcon
              title={error}
              className="login-alert"
            />
          )}
          <Form<Credentials>
            layout="vertical"
            requiredMark={false}
            initialValues={{ remember: false }}
            disabled={pending}
            onFinish={login}
          >
            <Form.Item
              name="username"
              label={t("Kullanıcı adı")}
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: t("Kullanıcı adınızı girin."),
                },
              ]}
            >
              <Input
                prefix={<UserOutlined />}
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="username"
                size="large"
                maxLength={50}
              />
            </Form.Item>
            <Form.Item
              name="password"
              label={t("Şifre")}
              rules={[{ required: true, message: t("Şifrenizi girin.") }]}
            >
              <Input
                type={visible ? "text" : "password"}
                id="password"
                suffix={
                  <button
                    className="password-toggle"
                    type="button"
                    aria-controls="password"
                    aria-label={t(visible ? "Şifreyi gizle" : "Şifreyi göster")}
                    onClick={() => setVisible(!visible)}
                  >
                    {visible ? <EyeInvisibleOutlined /> : <EyeOutlined />}
                  </button>
                }
                prefix={<LockOutlined />}
                autoComplete="current-password"
                size="large"
              />
            </Form.Item>
            <div className="login-options">
              <Form.Item name="remember" valuePropName="checked" noStyle>
                <Checkbox>{t("Beni hatırla")}</Checkbox>
              </Form.Item>
              <Button type="link" onClick={() => setHelp(true)}>
                {t("Şifremi unuttum")}
              </Button>
            </div>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={pending}
              iconPlacement="end"
              icon={<ArrowRightOutlined aria-hidden />}
            >
              {t("Giriş yap")}
            </Button>
          </Form>
        </div>
      </section>
      <Modal
        title={t("Hesap erişimi")}
        open={help}
        onCancel={() => setHelp(false)}
        footer={
          <Button type="primary" onClick={() => setHelp(false)}>
            {t("Tamam")}
          </Button>
        }
      >
        <p>
          {t(
            "Şifrenizi yenilemek için kurumunuzun sistem yöneticisiyle iletişime geçin. Hesabınıza ait kullanıcı adını paylaşın.",
          )}
        </p>
      </Modal>
    </main>
  );
}
