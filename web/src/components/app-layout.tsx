import { CatalogSync } from "../catalog/catalog-sync";
import { logoutSession } from "../auth/browser-session";
import { message } from "antd";
import { WorkspaceBrand } from "./workspace-brand";
import { useState } from "react";
import { Button, Dropdown, Layout } from "antd";
import {
  ApartmentOutlined,
  SettingOutlined,
  DashboardOutlined,
  MoonOutlined,
  SunOutlined,
  UserOutlined,
  CalendarOutlined,
  DownOutlined,
  LogoutOutlined,
  ScheduleOutlined,
  MenuOutlined,
  BellOutlined,
  BarChartOutlined,
} from "@ant-design/icons";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { LanguageSelect } from "../i18n/language-select";
import { getLanguage, useTranslation } from "../i18n/language";
import { roleLabels, useSession } from "../auth/use-session";

import { toggleTheme, useDarkMode } from "../theme";
const groups = [
  {
    name: "İzleme ve analiz",
    icon: <BarChartOutlined />,
    pages: [
      { path: "/notifications", label: "Bildirimler" },
      { path: "/reports", label: "Raporlar" },
    ],
  },
  {
    name: "Planlama",
    icon: <CalendarOutlined />,
    pages: [{ path: "/shifts", label: "Vardiya takvimi" }],
  },
  {
    name: "İş yönetimi",
    icon: <ScheduleOutlined />,
    pages: [
      { path: "/work-orders", label: "İş Emirleri" },
      { path: "/map", label: "Harita" },
    ],
  },
  {
    name: "Organizasyon",
    icon: <ApartmentOutlined />,
    pages: [
      { path: "/teams", label: "Ekipler" },
      { path: "/workforce-users", label: "Personeller" },
    ],
  },
  {
    name: "Ayarlar",
    icon: <SettingOutlined />,
    pages: [
      { path: "/settings/failure-codes", label: "Arıza ve Çözüm Kodları" },
    ],
  },
] as const;

export function AppLayout() {
  const t = useTranslation();
  const dark = useDarkMode();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isMapPage = pathname === "/map" || pathname === "/map/";
  const queryClient = useQueryClient();
  const { account } = useSession();
  const user = account.data;
  const [expanded, setExpanded] = useState(false);
  const [group, setGroup] = useState("");
  const active = (path: string) =>
    pathname === path || pathname.startsWith(path + "/");

  function closeMenu() {
    setExpanded(false);
    setGroup("");
  }
  async function logout() {
    try {
      await logoutSession();
    } catch {
      void message.error(t("Çıkış yapılamadı. Tekrar deneyin."));
      return;
    }
    queryClient.clear();
    void navigate("/login", { replace: true });
  }

  return (
    <Layout
      className={
        isMapPage ? "workspace-layout workspace-layout-map" : "workspace-layout"
      }
    >
      <nav
        aria-label={t("Ana menü")}
        className={expanded ? "side-nav expanded" : "side-nav"}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") setExpanded(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") closeMenu();
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) closeMenu();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.currentTarget.querySelector("button")?.focus();
            closeMenu();
          }
        }}
      >
        <div className="nav-brand-row">
          <Link
            to="/dashboard"
            className="nav-brand-link"
            aria-label={t("Ekipera ana sayfa")}
            onClick={closeMenu}
          >
            <WorkspaceBrand compact={!expanded} />
          </Link>
          <Button
            className="nav-expand-button"
            size="small"
            type="text"
            aria-label={t("Ana menü")}
            aria-expanded={expanded}
            icon={<MenuOutlined aria-hidden />}
            onClick={() => (expanded ? closeMenu() : setExpanded(true))}
          />
        </div>
        <Link
          className="dashboard-link"
          aria-label={t("Genel bakış")}
          aria-current={active("/dashboard") ? "page" : undefined}
          to="/dashboard"
          onPointerEnter={() => setGroup("")}
          onClick={closeMenu}
        >
          <DashboardOutlined />
          {expanded && t("Genel bakış")}
        </Link>
        {groups
          .filter((group) => group.name !== "Ayarlar" || user?.role === "ADMIN")
          .map(({ name, icon, pages }) => {
            const open = expanded && group === name;
            return (
              <div
                key={name}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") {
                    setExpanded(true);
                    setGroup(name);
                  }
                }}
              >
                <button
                  className={
                    pages.some((p) => active(p.path))
                      ? "category active"
                      : "category"
                  }
                  aria-label={t(name)}
                  aria-expanded={open}
                  onClick={() => {
                    setExpanded(true);
                    setGroup(name);
                  }}
                >
                  {icon}
                  {expanded && (
                    <>
                      <span>{t(name)}</span>
                      <DownOutlined className="nav-chevron" />
                    </>
                  )}
                </button>
                {open && (
                  <div className="nav-links">
                    {pages.map((p) => (
                      <Link
                        key={p.path}
                        to={p.path}
                        onClick={closeMenu}
                        aria-current={active(p.path) ? "page" : undefined}
                      >
                        {t(p.label)}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
      </nav>
      {expanded && (
        <div className="nav-shade" aria-hidden="true" onClick={closeMenu} />
      )}
      <Layout className="workspace-main">
        <Layout.Header className="workspace-header">
          {user && (
            <div className="workspace-account">
              <Button
                aria-label={t(dark ? "Aydınlık moda geç" : "Karanlık moda geç")}
                title={t(dark ? "Aydınlık moda geç" : "Karanlık moda geç")}
                icon={dark ? <SunOutlined /> : <MoonOutlined />}
                onClick={toggleTheme}
              />
              <Button
                aria-label={t("Bildirimler")}
                title={t("Bildirimler")}
                icon={<BellOutlined aria-hidden />}
                onClick={() => void navigate("/notifications")}
              />
              <LanguageSelect />
              <Dropdown
                trigger={["click"]}
                menu={{
                  items: [
                    {
                      key: "profile",
                      label: t("Profilim"),
                      icon: <UserOutlined />,
                      onClick: () => void navigate("/profile"),
                    },
                    {
                      key: "logout",
                      label: t("Çıkış"),
                      icon: <LogoutOutlined />,
                      onClick: logout,
                    },
                  ],
                }}
              >
                <Button
                  type="text"
                  className="account-identity"
                  aria-label={t("Hesabım") + " · " + user.username}
                >
                  <span className="account-avatar" aria-hidden="true">
                    {Array.from(user.username.trim())[0]?.toLocaleUpperCase(
                      getLanguage(),
                    )}
                  </span>
                  <span className="account-details">
                    <span className="workspace-username">{user.username}</span>
                    <span className="account-role">
                      {t(roleLabels[user.role])}
                    </span>
                  </span>
                  <DownOutlined />
                </Button>
              </Dropdown>
            </div>
          )}
        </Layout.Header>
        <Layout.Content
          className={
            isMapPage
              ? "workspace-content workspace-map-content"
              : "workspace-content"
          }
        >
          <CatalogSync>
            <Outlet />
          </CatalogSync>
        </Layout.Content>
      </Layout>
    </Layout>
  );
}
