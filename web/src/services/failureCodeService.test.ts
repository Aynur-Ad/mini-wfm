import { describe, expect, it, vi, afterEach } from "vitest";
import {
  createFailureCodeService,
  createMockFailureCodeTransport,
} from "./failureCodeService";
import { cascadePatch } from "../work-orders/fault-codes";
afterEach(() => vi.useRealTimers());
describe("Asenkron kod servisi", () => {
  it("dört çağrı aynı adapter sözleşmesini kullanır", async () => {
    const list = vi.fn().mockResolvedValue([]),
      service = createFailureCodeService({ list });
    const signal = new AbortController().signal;
    await service.getReasonCodes(signal);
    await service.getCauseCodes("ARZ-01", signal);
    await service.getRootCauseCodes("SBP-01", signal);
    await service.getResolutionCodes("KNK-02", signal);
    expect(list.mock.calls).toEqual([
      ["reasonCode", undefined, signal],
      ["causeCode", "ARZ-01", signal],
      ["rootCauseCode", "SBP-01", signal],
      ["resolutionCode", "KNK-02", signal],
    ]);
  });
  it("loading süresince bekler ve yalnız üst kodun çocuklarını getirir", async () => {
    vi.useFakeTimers();
    const service = createFailureCodeService(
      createMockFailureCodeTransport(180),
    );
    let done = false;
    const request = service.getCauseCodes("ARZ-02").then((rows) => {
      done = true;
      return rows;
    });
    await vi.advanceTimersByTimeAsync(179);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const rows = await request;
    expect(rows).toHaveLength(4);
    expect(rows.every((row) => row.parentId === "ARZ-02")).toBe(true);
  });
  it("eski isteği iptal eder; iptal edilmiş sinyali de kabul etmez", async () => {
    const transport = createMockFailureCodeTransport(500),
      controller = new AbortController();
    const request = transport.list("causeCode", "ARZ-01", controller.signal);
    controller.abort();
    await expect(request).rejects.toMatchObject({ name: "AbortError" });
    await expect(
      transport.list("reasonCode", undefined, controller.signal),
    ).rejects.toMatchObject({ name: "AbortError" });
  });
  it("üst değişimi tüm alt seçimleri null yapar", () => {
    expect(cascadePatch("reasonCode", "ARZ-03")).toEqual({
      reasonCode: "ARZ-03",
      causeCode: null,
      rootCauseCode: null,
      resolutionCode: null,
    });
    expect(cascadePatch("causeCode", null)).toEqual({
      causeCode: null,
      rootCauseCode: null,
      resolutionCode: null,
    });
    expect(cascadePatch("rootCauseCode", "KNK-02")).toEqual({
      rootCauseCode: "KNK-02",
      resolutionCode: null,
    });
  });
});
