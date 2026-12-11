import { expect, it } from "vitest";
import { readConfig } from "./config.ts";
const env = {
  SIM_API_URL: "http://localhost:3000/api/",
  SIM_ADMIN_USERNAME: "admin",
  SIM_ADMIN_PASSWORD: "test-secret",
};
it("varsayılanlar ve CLI parametreleri", () => {
  expect(readConfig(env, [])).toMatchObject({
    apiUrl: "http://localhost:3000/api",
    count: 20,
    intervalSeconds: 10,
  });
  expect(readConfig(env, ["--count", "3", "--interval=2"])).toMatchObject({
    count: 3,
    intervalSeconds: 2,
  });
});
it.each([
  ["--count", "0"],
  ["--count", "1.5"],
  ["--interval", "0"],
  ["--interval", "NaN"],
])("geçersiz parametreler %j", (...args) =>
  expect(() => readConfig(env, args)).toThrow(),
);
it.each([
  { ...env, SIM_ADMIN_PASSWORD: "" },
  { ...env, SIM_API_URL: "invalid" },
  { ...env, SIM_API_URL: "file:///tmp/test" },
  { ...env, SIM_API_URL: "http://admin:secret@localhost/api" },
])("ayar hatası hassas değerleri içermez", (value) => {
  try {
    readConfig(value, []);
    expect.fail("must reject");
  } catch (error) {
    expect(String(error)).not.toContain("test-secret");
    expect(String(error)).not.toContain("admin:secret");
  }
});
