import {
  CalendarOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  TeamOutlined,
  ScheduleOutlined,
  CheckOutlined,
} from "@ant-design/icons";
import { WorkspaceBrand } from "./workspace-brand";
import { useTranslation } from "../i18n/language";
import "./login-welcome-panel.css";

export function LoginWelcomePanel() {
  const t = useTranslation();
  return (
    <section className="login-cover login-welcome-panel" aria-label="Ekipera">
      <div className="welcome-sparks" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} />
        ))}
      </div>
      <WorkspaceBrand />
      <div className="welcome-panel-body">
        <div className="login-cover-copy">
          <h2>{t("Ekibiniz ve planınız aynı yerde.")}</h2>
          <p>{t("Ekipler, personel ve iş emirleri bir arada.")}</p>
        </div>
        <figure className="welcome-scene">
          <figcaption className="scene-caption">
            <CalendarOutlined aria-hidden /> {t("Örnek haftalık plan")}
          </figcaption>
          <div className="scene-team scene-glass" aria-hidden="true">
            <div className="scene-card-label">
              <TeamOutlined /> {t("Ekipler")}
              <span className="scene-dots">•••</span>
            </div>
            <div className="scene-team-bottom">
              <div className="scene-avatars">
                {["AY", "DK", "SE", "MK"].map((initials) => (
                  <span key={initials}>{initials}</span>
                ))}
              </div>
              <span className="scene-team-status">
                <i />
                {t("Plan hazır")}
              </span>
            </div>
          </div>
          <div className="scene-plan scene-glass" aria-hidden="true">
            <TeamOutlined />
            <div>
              {t("Ekip planı güncel")}
              <span className="scene-mini-bars">
                <i />
                <i />
                <i />
              </span>
            </div>
          </div>
          <div className="showcase-board scene-glass" aria-hidden="true">
            <div className="showcase-grid">
              <small>{t("Ekip")}</small>
              {(["Pzt", "Sal", "Çar", "Per", "Cum"] as const).map((day) => (
                <small key={day}>{t(day)}</small>
              ))}
              <div className="showcase-lane">
                <b>{t("Saha ekibi")}</b>
                <div className="showcase-track">
                  <span className="showcase-shift morning">
                    {t("Gündüz vardiyası")}
                  </span>
                </div>
              </div>
              <div className="showcase-lane">
                <b>{t("Bakım ekibi")}</b>
                <div className="showcase-track">
                  <span className="showcase-shift evening">
                    {t("Akşam vardiyası")}
                  </span>
                </div>
              </div>
              <div className="showcase-lane">
                <b>{t("Destek ekibi")}</b>
                <div className="showcase-track">
                  <span className="showcase-shift support">
                    {t("Gündüz vardiyası")}
                  </span>
                  <span className="showcase-shift night">{t("Gece")}</span>
                </div>
              </div>
            </div>
            <svg
              className="scene-connections"
              viewBox="0 0 500 210"
              preserveAspectRatio="none"
              fill="none"
            >
              <path
                className="connection-mint"
                d="M190 58 C190 96 242 65 242 103"
              />
              <path
                className="connection-sand"
                d="M305 64 C352 64 340 103 367 103"
              />
              <path className="connection-mint" d="m237 96 5 8 5-8" />
              <path className="connection-sand" d="m360 98 8 5-8 5" />
            </svg>
          </div>
          <div className="scene-approved scene-glass" aria-hidden="true">
            <span className="scene-check">
              <CheckOutlined />
            </span>
            <div>
              {t("Vardiya onaylandı")}
              <small>{t("Örnek plan")}</small>
            </div>
            <CheckCircleOutlined className="scene-approved-mark" />
          </div>
          <div className="scene-ready scene-glass" aria-hidden="true">
            <CheckCircleOutlined />
            {t("Plan hazır")}
          </div>
          <div className="scene-calendar scene-glass" aria-hidden="true">
            <ClockCircleOutlined />
            <div>
              {t("Vardiya takvimi")}
              <i className="scene-progress" />
            </div>
          </div>
        </figure>
        <div className="welcome-module-strip">
          <span>
            <TeamOutlined aria-hidden /> {t("Ekipler")}
          </span>
          <span>
            <CalendarOutlined aria-hidden /> {t("Vardiya takvimi")}
          </span>
          <span>
            <ScheduleOutlined aria-hidden /> {t("İş Emirleri")}
          </span>
        </div>
      </div>
    </section>
  );
}
