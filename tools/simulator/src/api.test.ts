import { afterEach, expect, it, vi } from "vitest";
import { SimulatorApi } from "./api.ts";
import type { Config } from "./config.ts";
const config: Config = {
  apiUrl: "http://localhost/api",
  username: "admin",
  password: "secret",
  count: 103,
  intervalSeconds: 10,
};
const login = { accessToken: "token", expiresIn: 900, user: { role: "ADMIN" } };
const reply = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status });
afterEach(() => vi.useRealTimers());
it("aktif personelde sayfalama ve N sınırı, açık iş emirlerinde tüm sayfalar", async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(reply(login))
    .mockResolvedValueOnce(
      reply({
        data: Array.from({ length: 100 }, (_, id) => ({
          id: id + 1,
          isActive: true,
        })),
        total: 105,
      }),
    )
    .mockResolvedValueOnce(
      reply({
        data: Array.from({ length: 5 }, (_, i) => ({
          id: i + 101,
          isActive: true,
        })),
        total: 105,
      }),
    );
  const api = new SimulatorApi(config, new AbortController().signal, fetcher);
  expect(await api.staff()).toHaveLength(103);
  expect(fetcher.mock.calls[1][0]).toContain("isActive=true&page=1&limit=100");
  expect(fetcher.mock.calls[2][0]).toContain("page=2");
  fetcher
    .mockResolvedValueOnce(reply({ data: [{ id: 1 }], total: 2 }))
    .mockResolvedValueOnce(reply({ data: [{ id: 2 }], total: 2 }));
  expect(await api.orders()).toHaveLength(2);
  expect(fetcher.mock.calls[3][0]).toContain("status=OPEN");
});
it("401 sonrası yeniden giriş yapıp aynı isteği bir kez tekrarlar", async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(reply(login))
    .mockResolvedValueOnce(reply({}, 401))
    .mockResolvedValueOnce(reply({ ...login, accessToken: "new" }))
    .mockResolvedValueOnce(reply({ updated: true }));
  expect(
    await new SimulatorApi(
      config,
      new AbortController().signal,
      fetcher,
    ).record(7, { lat: 41, lng: 29 }, "2026-12-09T10:00:00Z"),
  ).toEqual({ updated: true });
  expect(fetcher.mock.calls).toHaveLength(4);
  expect(fetcher.mock.calls[3][1]?.headers).toMatchObject({
    Authorization: "Bearer new",
  });
});
it("token süresi dolmadan oturumu yeniler", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(reply(login))
    .mockResolvedValueOnce(reply({ updated: true }))
    .mockResolvedValueOnce(reply(login))
    .mockResolvedValueOnce(reply({ updated: true }));
  const api = new SimulatorApi(config, new AbortController().signal, fetcher);
  await api.record(7, { lat: 41, lng: 29 }, "2026-12-09T10:00:00Z");
  vi.setSystemTime(871000);
  await api.record(7, { lat: 41, lng: 29 }, "2026-12-09T10:00:00Z");
  expect(fetcher.mock.calls[2][0]).toContain("/auth/login");
});
it("admin olmayan oturumu reddeder", async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValue(reply({ ...login, user: { role: "VIEWER" } }));
  await expect(
    new SimulatorApi(config, new AbortController().signal, fetcher).staff(),
  ).rejects.toThrow("admin");
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("HTTP hata gövdesini ve ağ hatasındaki hassas veriyi dışarı taşımaz", async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(reply(login))
    .mockResolvedValueOnce(
      reply({ coordinates: "41,29", password: "secret" }, 500),
    )
    .mockRejectedValueOnce(new Error("secret lat=41"));
  const api = new SimulatorApi(config, new AbortController().signal, fetcher);
  await expect(api.staff()).rejects.toThrow("HTTP 500");
  await expect(api.staff()).rejects.toThrow("API bağlantısı");
});
