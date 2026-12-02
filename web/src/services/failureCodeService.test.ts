import { describe, expect, it, vi } from "vitest";
import { createFailureCodeService } from "./failureCodeService";
import { cascadePatch } from "../work-orders/fault-codes";
const page = { data: [], total: 0, page: 1, limit: 40, revision: 1 };
describe("Parçalı kod servisi", () => {
  it("yalnız istenen dalı ve sayfayı taşır; tekrarı önbellekten karşılar", async () => {
    const list = vi.fn().mockResolvedValue(page),
      service = createFailureCodeService({ list });
    await service.getReasons();
    expect(list).toHaveBeenCalledTimes(1);
    await service.getCausesByReason("ARZ-01", { page: 2, search: "kablo" });
    await service.getCausesByReason("ARZ-01", { page: 2, search: "kablo" });
    expect(list).toHaveBeenCalledTimes(2);
    expect(list.mock.calls[1]).toEqual([
      "causeCode",
      "ARZ-01",
      { page: 2, search: "kablo" },
    ]);
    await service.getCausesByReason("ARZ-02");
    expect(list).toHaveBeenCalledTimes(3);
  });
  it("çözüm güncellemesi diğer koleksiyon önbelleğini silmez", async () => {
    const list = vi.fn().mockResolvedValue(page),
      service = createFailureCodeService({ list });
    await service.getReasons();
    await service.getResolutionsByRootCause("KNK-02");
    service.invalidate(["resolutionCode"]);
    await service.getReasons();
    await service.getResolutionsByRootCause("KNK-02");
    expect(list).toHaveBeenCalledTimes(3);
  });
  it("TTL dolunca yeniden yükler; iptal edilmiş istek önbellekten bile dönmez", async () => {
    let now = 100;
    const time = vi.spyOn(Date, "now").mockImplementation(() => now);
    try {
      const list = vi.fn().mockResolvedValue(page),
        service = createFailureCodeService({ list }, 100);
      await service.getReasons();
      now += 101;
      await service.getReasons();
      expect(list).toHaveBeenCalledTimes(2);
      const controller = new AbortController();
      controller.abort();
      await expect(
        service.getReasons({ signal: controller.signal }),
      ).rejects.toMatchObject({ name: "AbortError" });
    } finally {
      time.mockRestore();
    }
  });
  it("güncellemeden önce başlamış geç yanıtı önbelleğe koymaz", async () => {
    let resolve!: (value: typeof page) => void;
    const list = vi
        .fn()
        .mockImplementationOnce(
          () =>
            new Promise((r) => {
              resolve = r;
            }),
        )
        .mockResolvedValue(page),
      service = createFailureCodeService({ list });
    const old = service.getReasons();
    service.invalidate();
    resolve(page);
    await old;
    await service.getReasons();
    expect(list).toHaveBeenCalledTimes(2);
  });
  it("üst değişince bütün alt seçimleri temizler", () => {
    expect(cascadePatch("causeCode", null)).toEqual({
      causeCode: null,
      rootCauseCode: null,
      resolutionCode: null,
    });
  });
  it("Admin pasif listesi ve iş emri aktif listesi aynı önbellek girdisini paylaşmaz", async () => {
    const list = vi.fn().mockResolvedValue(page),
      service = createFailureCodeService({ list });
    await service.getReasons({ includeInactive: true });
    await service.getReasons({ includeInactive: false });
    expect(list).toHaveBeenCalledTimes(2);
    await service.getReasons({ includeInactive: true });
    expect(list).toHaveBeenCalledTimes(2);
  });
});
