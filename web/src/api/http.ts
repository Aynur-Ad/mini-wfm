import { refreshSession } from "../auth/browser-session";
import { getLanguage } from "../i18n/language";
import { translator } from "../i18n/messages";
import axios, { isAxiosError, isCancel } from "axios";
import { message } from "antd";
import type { ApiErrorResponse } from "../types";
import { getAccessToken, setAccessToken } from "../auth/session";

export function apiErrorMessage(
  error: unknown,
  fallback = translator(getLanguage())("Sunucuya ulaşılamıyor"),
) {
  if (!isAxiosError<ApiErrorResponse>(error)) return fallback;
  const value = error.response?.data?.message;
  return Array.isArray(value) ? value.join(", ") : value || fallback;
}

export const http = axios.create({
  baseURL: "/api",
  headers: { "Content-Type": "application/json" },
});

http.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) config.headers.set("Authorization", `Bearer ${token}`);
  return config;
});

http.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (isCancel(error) || !isAxiosError<ApiErrorResponse>(error))
      return Promise.reject(error);
    // Giriş formu yanlış parola yanıtını kendi içinde gösterir.
    if (error.config?.url === "/auth/login") return Promise.reject(error);
    if (error.response?.status === 401) {
      const token = getAccessToken();
      const original = error.config;
      if (token && original && !("ekiperaRetried" in original)) {
        Object.assign(original, { ekiperaRetried: true });
        const renewed =
          original.headers.get("Authorization") === `Bearer ${token}`
            ? await refreshSession()
            : token;
        if (renewed) {
          original.headers.set("Authorization", `Bearer ${renewed}`);
          return http.request(original);
        }
      }
      // Önceki oturumdan gecikmeli dönen yanıt yeni oturumu kapatmamalı.
      const current = getAccessToken();
      if (
        current &&
        error.config?.headers.get("Authorization") === `Bearer ${current}`
      )
        setAccessToken(null);
    } else if (error.response?.status === 403) {
      void message.error(
        translator(getLanguage())("Bu işlem için yetkiniz yok"),
      );
    } else {
      void message.error(apiErrorMessage(error));
    }
    return Promise.reject(error);
  },
);
