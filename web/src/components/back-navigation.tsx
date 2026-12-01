import "./navigation.css";
import { Button } from "antd";
import { ArrowLeftOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "../i18n/language";
import { useSmartBack } from "../navigation/use-smart-navigation";

export function BackNavigation({
  home = false,
  onBack,
  disabled = false,
}: {
  home?: boolean;
  onBack?: () => void;
  disabled?: boolean;
}) {
  const t = useTranslation(),
    navigate = useNavigate(),
    smart = useSmartBack();
  const toHome = !onBack && (home || !smart.canGoBack);
  return (
    <Button
      className="back-navigation"
      disabled={disabled}
      icon={<ArrowLeftOutlined aria-hidden className="back-navigation-arrow" />}
      onClick={
        onBack ?? (home ? () => void navigate("/dashboard") : smart.back)
      }
    >
      {t(toHome ? "Genel bakışa dön" : "Geri dön")}
    </Button>
  );
}
