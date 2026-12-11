import { afterEach, describe, it, expect, vi } from "vitest";
import { getAccessToken, setAccessToken, subscribeToSession } from "./session";
afterEach(() => setAccessToken(null));
describe("Bellekte erişim tokenı", () => {
  it("tokenı tarayıcı depolarına yazmaz ve eski sürümden kalanları temizler", () => {
    localStorage.setItem("mini-wfm.access-token", "legacy");
    sessionStorage.setItem("mini-wfm.access-token", "legacy");
    setAccessToken("new");
    expect(getAccessToken()).toBe("new");
    expect(localStorage.getItem("mini-wfm.access-token")).toBeNull();
    expect(sessionStorage.getItem("mini-wfm.access-token")).toBeNull();
  });
  it("çıkışta tokenı siler", () => {
    setAccessToken("new");
    setAccessToken(null);
    expect(getAccessToken()).toBeNull();
  });
  it("aynı sekmedeki dinleyiciyi günceller ve aboneliği kaldırır", () => {
    const listener = vi.fn(),
      stop = subscribeToSession(listener);
    setAccessToken("new");
    setAccessToken(null);
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    setAccessToken(null);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
