import { parseArgs } from "node:util";
export interface Config {
  apiUrl: string;
  username: string;
  password: string;
  count: number;
  intervalSeconds: number;
}
export function readConfig(env: NodeJS.ProcessEnv, args: string[]): Config {
  const { values } = parseArgs({
    args,
    options: { count: { type: "string" }, interval: { type: "string" } },
    strict: true,
  });
  const count = Number(values.count ?? 20),
    intervalSeconds = Number(values.interval ?? 10);
  if (!Number.isSafeInteger(count) || count < 1)
    throw new Error("--count pozitif tam sayı olmalı");
  if (!Number.isSafeInteger(intervalSeconds) || intervalSeconds < 1)
    throw new Error("--interval saniye cinsinden pozitif tam sayı olmalı");
  if (
    !env.SIM_API_URL ||
    !env.SIM_ADMIN_USERNAME?.trim() ||
    !env.SIM_ADMIN_PASSWORD
  )
    throw new Error(
      "tools/simulator/.env içinde SIM_API_URL, SIM_ADMIN_USERNAME ve SIM_ADMIN_PASSWORD gerekli",
    );
  let url: URL;
  try {
    url = new URL(env.SIM_API_URL);
  } catch {
    throw new Error("SIM_API_URL geçerli bir HTTP(S) adresi olmalı");
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error(
      "SIM_API_URL kullanıcı bilgisi, query veya fragment içermeyen bir HTTP(S) adresi olmalı",
    );
  return {
    apiUrl: url.href.replace(/\/$/, ""),
    username: env.SIM_ADMIN_USERNAME.trim(),
    password: env.SIM_ADMIN_PASSWORD,
    count,
    intervalSeconds,
  };
}
