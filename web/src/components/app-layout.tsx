import { brand } from "../brand";
import { useNarrow } from "../responsive/use-narrow";
import { Drawer } from "antd";
import { NotificationBell } from "./notification-bell";
import energyHeader from "../assets/energy-header.svg";
import energyGrid from "../assets/energy-grid.svg";
import "./energy-workspace.css";
import { CatalogSync } from "../catalog/catalog-sync";
import { logoutSession } from "../auth/browser-session";
import { message } from "antd";
import { WorkspaceBrand } from "./workspace-brand";
import { useRef, useState } from "react";
import { Button, Dropdown, Layout, Popover } from "antd";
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
    name: "Envanter",
    icon: <ApartmentOutlined />,
    pages: [
      { path: "/inventory/warehouses", label: "Depolar" },
      { path: "/inventory/materials", label: "Malzemeler" },
      { path: "/inventory/movements", label: "Stok hareketleri" },
    ],
  },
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
    pages: [
      { path: "/shifts", label: "Vardiya takvimi" },
      { path: "/leaves", label: "İzinler" },
    ],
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
  const mobile = useNarrow();
  const [desktopOpen, setExpanded] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const expanded = mobile || desktopOpen;
  const [group, setGroup] = useState("");
  const [flyout, setFlyout] = useState("");
  const flyoutTrigger = useRef<HTMLButtonElement | null>(null);
  const flyoutBlocked = useRef(false);
  function closeFlyout() {
    flyoutBlocked.current = true;
    setFlyout("");
  }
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

  const navigation = (
    <nav
      onClick={(event) => {
        if (
          mobile &&
          event.target instanceof Element &&
          event.target.closest("a")
        )
          setMenuVisible(false);
      }}
      aria-label={t("Ana menü")}
      className={expanded ? "side-nav expanded" : "side-nav"}
    >
      <div className="nav-brand-row">
        <Link
          to="/dashboard"
          className="nav-brand-link"
          aria-label={t("{brand} ana sayfa", { brand: brand.name })}
        >
          <WorkspaceBrand compact={!expanded} />
        </Link>
        {!mobile && (
          <Button
            className="nav-expand-button"
            size="small"
            type="text"
            aria-label={t("Ana menü")}
            aria-expanded={expanded}
            icon={<MenuOutlined aria-hidden />}
            onClick={() => {
              closeFlyout();
              if (expanded) closeMenu();
              else setExpanded(true);
            }}
          />
        )}
      </div>
      <Link
        className="dashboard-link"
        aria-label={t("Ana Sayfa")}
        aria-current={active("/dashboard") ? "page" : undefined}
        to="/dashboard"
      >
        <DashboardOutlined />
        {expanded && t("Ana Sayfa")}
      </Link>
      {groups
        .filter((group) => group.name !== "Ayarlar" || user?.role === "ADMIN")
        .map(({ name, icon, pages }) => {
          const open = expanded && group === name;
          return (
            <div key={name}>
              <Popover
                open={!expanded && flyout === name}
                trigger={expanded ? [] : ["hover", "click"]}
                placement="rightTop"
                destroyOnHidden
                fresh
                mouseEnterDelay={0}
                motion={{ motionName: "" }}
                mouseLeaveDelay={0.15}
                onOpenChange={(open) => {
                  if (open && flyoutBlocked.current) return;
                  setFlyout((current) =>
                    open ? name : current === name ? "" : current,
                  );
                }}
                classNames={{ root: "workspace-nav-flyout" }}
                content={
                  <div
                    hidden={expanded || flyout !== name}
                    className="nav-flyout-content"
                    role="menu"
                    onKeyDown={(event) => {
                      const items = Array.from(
                        event.currentTarget.querySelectorAll("a"),
                      );
                      const index = items.indexOf(
                        event.target as HTMLAnchorElement,
                      );
                      if (
                        event.key === "Escape" ||
                        event.key === "ArrowLeft" ||
                        event.key === "Tab"
                      ) {
                        event.preventDefault();
                        flyoutTrigger.current?.focus();
                        closeFlyout();
                      } else if (
                        ["ArrowUp", "ArrowDown", "Home", "End"].includes(
                          event.key,
                        )
                      ) {
                        event.preventDefault();
                        const n =
                          event.key === "Home"
                            ? 0
                            : event.key === "End"
                              ? items.length - 1
                              : (index +
                                  (event.key === "ArrowDown" ? 1 : -1) +
                                  items.length) %
                                items.length;
                        items[n]?.focus();
                      }
                    }}
                    aria-label={t(name)}
                  >
                    <div className="nav-flyout-title">
                      {icon}
                      <strong>{t(name)}</strong>
                    </div>
                    {pages.map((page) => (
                      <Link
                        key={page.path}
                        role="menuitem"
                        to={page.path}
                        aria-current={active(page.path) ? "page" : undefined}
                        onClick={closeFlyout}
                      >
                        {t(page.label)}
                      </Link>
                    ))}
                  </div>
                }
              >
                <button
                  className={
                    pages.some((p) => active(p.path))
                      ? "category active"
                      : "category"
                  }
                  onKeyDown={(event) => {
                    if (expanded) return;
                    if (event.key === "Escape") {
                      closeFlyout();
                      return;
                    }
                    if (
                      ["ArrowRight", "ArrowDown", "Enter", " "].includes(
                        event.key,
                      )
                    ) {
                      event.preventDefault();
                      flyoutTrigger.current = event.currentTarget;
                      flyoutBlocked.current = false;
                      setFlyout(name);
                      requestAnimationFrame(() =>
                        document
                          .querySelector<HTMLElement>(
                            ".workspace-nav-flyout [role=menu]:not([hidden]) a",
                          )
                          ?.focus(),
                      );
                    }
                  }}
                  onMouseEnter={() => {
                    flyoutBlocked.current = false;
                    if (!expanded) setFlyout(name);
                  }}
                  onBlur={(event) => {
                    if (
                      !expanded &&
                      !(
                        event.relatedTarget instanceof Element &&
                        event.relatedTarget.closest(".nav-flyout-content")
                      )
                    ) {
                      setFlyout((current) => (current === name ? "" : current));
                    }
                  }}
                  onFocus={(event) => {
                    flyoutTrigger.current = event.currentTarget;
                    flyoutBlocked.current = false;
                    if (!expanded) setFlyout(name);
                  }}
                  aria-label={t(name)}
                  aria-expanded={expanded ? open : flyout === name}
                  aria-haspopup={!expanded ? "menu" : undefined}
                  onClick={() => {
                    if (expanded) setGroup(group === name ? "" : name);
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
              </Popover>
              {open && (
                <div className="nav-links">
                  {pages.map((p) => (
                    <Link
                      key={p.path}
                      to={p.path}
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
      <div className="energy-sidebar-art" aria-hidden="true">
        <img src={energyGrid} alt="" draggable={false} />
      </div>
    </nav>
  );
  return (
    <Layout
      className={
        "workspace-layout" +
        (isMapPage ? " workspace-layout-map" : "") +
        (!mobile && expanded ? " nav-open" : "")
      }
    >
      {mobile ? (
        <Drawer
          destroyOnHidden
          title={t("Ana menü")}
          placement="left"
          size="min(300px, 88vw)"
          rootClassName="handset-drawer"
          open={menuVisible}
          onClose={() => setMenuVisible(false)}
        >
          {navigation}
        </Drawer>
      ) : (
        navigation
      )}

      <Layout className="workspace-main">
        <Layout.Header className="workspace-header">
          {mobile && (
            <Button
              className="mobile-navigation"
              type="text"
              aria-label={t("Ana menü")}
              aria-expanded={menuVisible}
              icon={<MenuOutlined aria-hidden />}
              onClick={() => setMenuVisible(true)}
            />
          )}
          <div
            className="workspace-header-visual"
            aria-hidden="true"
            style={{ backgroundImage: `url("${energyHeader}")` }}
          />
          {user && (
            <div className="workspace-account">
              <Button
                aria-label={t(dark ? "Aydınlık moda geç" : "Karanlık moda geç")}
                title={t(dark ? "Aydınlık moda geç" : "Karanlık moda geç")}
                icon={dark ? <SunOutlined /> : <MoonOutlined />}
                onClick={toggleTheme}
              />
              <NotificationBell />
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
