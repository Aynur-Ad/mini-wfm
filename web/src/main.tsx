import { applyBrand } from "./brand";
import { SessionBootstrap } from "./components/session-bootstrap";
// web/src/main.tsx
import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { applyTheme, useDarkMode } from "./theme";
import { ConfigProvider, theme } from "antd";
import trTR from "antd/locale/tr_TR";
import enGB from "antd/locale/en_GB";
import { applyLanguage, getLanguage, useLanguage } from "./i18n/language";
import { router } from "./router";
import "./index.css";
import "./workspace-polish.css";
import "./forms-polish.css";
import "./responsive/layout.css";

applyBrand();
applyTheme();
applyLanguage(getLanguage());

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  const dark = useDarkMode();
  const language = useLanguage();
  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider
        locale={language === "en" ? enGB : trTR}
        theme={{
          algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
          token: {
            colorPrimary: dark ? "#7BCAC6" : "#134E4A",
            colorLink: dark ? "#95D8D2" : "#134E4A",
            colorPrimaryText: dark ? "#9FDAD5" : "#0D3B38",
            colorTextLightSolid: dark ? "#101f30" : "#ffffff",
            colorSuccess: dark ? "#76bc9f" : "#327349",
            colorWarning: dark ? "#e4b06d" : "#9c641c",
            colorError: dark ? "#ec9296" : "#b44550",
            colorBgBase: dark ? "#18242E" : "#ffffff",
            colorBgContainer: dark ? "#22313C" : "#ffffff",
            colorBgElevated: dark ? "#2B3D49" : "#ffffff",
            colorBgLayout: dark ? "#18242E" : "#F2F5F7",
            colorText: dark ? "#E1EDF2" : "#243746",
            colorTextSecondary: dark ? "#B1C5D0" : "#536677",
            colorTextPlaceholder: dark ? "#a4b3c5" : "#60748b",
            colorBorder: dark ? "#4a605f" : "#b6cac7",
            colorBorderSecondary: dark ? "#384f50" : "#d3e2df",
            controlHeight: 36,
            borderRadius: 7,
            fontFamily: 'Inter, "Segoe UI", sans-serif',
          },
          components: {
            Button: {
              fontWeight: 600,
              primaryShadow: "0 2px 4px #102d4c24",
              defaultShadow: "0 1px 2px #102d4c0c",
            },
            Card: { headerFontSize: 16, headerHeight: 54 },
            Table: {
              headerBg: dark ? "#293c3e" : "#e4eeec",
              headerColor: dark ? "#c6dbd8" : "#365354",
              rowHoverBg: dark ? "#2b4446" : "#eef7f5",
              borderColor: dark ? "#384f50" : "#d7e4e1",
              cellPaddingBlock: 13,
            },
          },
        }}
      >
        <SessionBootstrap>
          <RouterProvider router={router} />
        </SessionBootstrap>
      </ConfigProvider>
    </QueryClientProvider>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
