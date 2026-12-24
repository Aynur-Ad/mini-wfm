import { afterEach, describe, it, expect, vi } from "vitest";
import { refreshSession, logoutSession } from "./browser-session";
import {
  setAccessToken,
  getAccessToken,
  sessionRevision,
  getBrowserSessionInfo,
} from "./session";
afterEach(() => {
  setAccessToken(null);
  localStorage.removeItem("wfm-logout");
  localStorage.removeItem("ekipera-logout");
  vi.restoreAllMocks();
});
describe("Oturum yenileme istemcisi", () => {
  it("eşzamanlı yenilemeleri tek istekte birleştirir ve tokenı yalnız bellekte tutar", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          accessToken: "new",
          rememberMe: true,
          sessionExpiresAt: "2026-12-31T00:00:00Z",
        }),
        { status: 200 },
      ),
    );
    const results = await Promise.all([refreshSession(), refreshSession()]);
    expect(results).toEqual(["new", "new"]);
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledWith(
      "/api/auth/refresh",
      expect.objectContaining({ headers: { "X-WFM-Session": "1" } }),
    );
    expect(localStorage.getItem("mini-wfm.access-token")).toBeNull();
    expect(getBrowserSessionInfo()?.rememberMe).toBe(true);
  });
  it("geçersiz yenileme oturumunda tokenı temizler", async () => {
    setAccessToken("old");
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(null, { status: 401 }),
    );
    expect(await refreshSession()).toBeNull();
    expect(getAccessToken()).toBeNull();
  });
  it("servis bağlantı hatasını oturum süresi dolmuş gibi yorumlamaz", async () => {
    setAccessToken("old");
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(null, { status: 503 }),
    );
    await expect(refreshSession()).rejects.toThrow();
    expect(getAccessToken()).toBe("old");
  });
  it("çıkış sunucuda tamamlanmadan yerel oturumu silmez", async () => {
    setAccessToken("old");
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 503 }));
    await expect(logoutSession()).rejects.toThrow();
    expect(getAccessToken()).toBe("old");
    fetch.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await logoutSession();
    const signal = localStorage.getItem("wfm-logout");
    expect(signal).toBeTruthy();
    expect(localStorage.getItem("ekipera-logout")).toBe(signal);
    expect(getAccessToken()).toBeNull();
  });
  it("eski ve yeni sekmelerden gelen aynı çıkışı bir kez uygular", () => {
    setAccessToken("old");
    const before = sessionRevision();
    for (const key of ["ekipera-logout", "wfm-logout"]) {
      window.dispatchEvent(new StorageEvent("storage", { key, newValue: "signal-1" }));
    }
    expect(getAccessToken()).toBeNull();
    expect(sessionRevision()).toBe(before + 1);
    setAccessToken("new");
    window.dispatchEvent(
      new StorageEvent("storage", { key: "wfm-logout", newValue: "signal-2" }),
    );
    expect(getAccessToken()).toBeNull();
  });
  it("eski yenileme yanıtı yeni giriş yapılmış hesabın tokenını ezmez", async () => {
    let finish!: (response: Response) => void;
    vi.spyOn(globalThis, "fetch").mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const pending = refreshSession();
    setAccessToken("new-login");
    finish(
      new Response(JSON.stringify({ accessToken: "stale" }), { status: 200 }),
    );
    await pending;
    expect(getAccessToken()).toBe("new-login");
  });
});
