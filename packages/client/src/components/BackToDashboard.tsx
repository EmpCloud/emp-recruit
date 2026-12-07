import { useTranslation } from "react-i18next";

export function BackToDashboard() {
  const { t } = useTranslation();
  const isSSO = localStorage.getItem('sso_source') === 'empcloud';
  if (!isSSO) return null;

  return (
    <a
      href="https://app.empcloud.com/"
      className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 transition-colors"
    >
      <span>&larr; {t("components.backToDashboard.label")}</span>
    </a>
  );
}
