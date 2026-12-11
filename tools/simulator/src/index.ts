import { loadEnvFile } from "node:process";
import { readConfig } from "./config.ts";
import { simulate } from "./simulator.ts";
const controller = new AbortController();
const stop = () => controller.abort();
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
try {
  try {
    loadEnvFile(".env");
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT"))
      throw new Error(".env dosyası okunamadı");
  }
  const config = readConfig(process.env, process.argv.slice(2));
  await simulate(config, { signal: controller.signal });
} catch (error) {
  // Parsing libraries may include raw CLI values in errors; credentials only belong in .env.
  console.error(
    error instanceof Error && error.name !== "TypeError"
      ? error.message
      : "Simülatör ayarları geçersiz",
  );
  process.exitCode = 1;
} finally {
  process.off("SIGINT", stop);
  process.off("SIGTERM", stop);
}
