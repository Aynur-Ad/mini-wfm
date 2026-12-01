import "./navigation.css";
import type { ReactNode } from "react";
import { Breadcrumb } from "antd";
import { HomeOutlined, RightOutlined } from "@ant-design/icons";
import { Link } from "react-router-dom";
import { useTranslation } from "../i18n/language";
import { ReturnLink } from "./return-link";
import { BackNavigation } from "./back-navigation";
interface Props {
  title: string;
  id?: string;
  actions?: ReactNode;
  prefix?: ReactNode;
  crumbs?: { label: string; to?: string }[];
  back?: "smart" | "home";
  homePage?: boolean;
  className?: string;
}
export function PageHeader({
  title,
  id,
  actions,
  prefix,
  crumbs,
  back,
  homePage = false,
  className = "",
}: Props) {
  const t = useTranslation();
  const path = crumbs ?? [{ label: title }];
  return (
    <>
      {!homePage && (
        <Breadcrumb
          className="page-breadcrumb"
          aria-label={t("Sayfa yolu")}
          separator={<RightOutlined aria-hidden />}
          items={[
            {
              title: (
                <Link to="/dashboard" className="breadcrumb-home">
                  <HomeOutlined aria-hidden />
                  {t("Genel bakış")}
                </Link>
              ),
            },
            ...path.map((crumb) => ({
              title: crumb.to ? (
                <ReturnLink to={crumb.to}>{crumb.label}</ReturnLink>
              ) : (
                <span aria-current="page">{crumb.label}</span>
              ),
            })),
          ]}
        />
      )}
      <header className={"workspace-page-heading " + className}>
        <div className="page-title-block">
          {prefix}
          <h1 id={id}>{title}</h1>
        </div>
        {(actions || back) && (
          <div className="page-header-actions">
            {back && <BackNavigation home={back === "home"} />} {actions}
          </div>
        )}
      </header>
    </>
  );
}
