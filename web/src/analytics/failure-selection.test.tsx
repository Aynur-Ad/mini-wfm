import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { ConfigProvider } from "antd";
import dayjs from "dayjs";
import type { FailureAnalysisRow } from "./failure-analysis";
const mock = vi.hoisted(() => ({
  rows: [] as FailureAnalysisRow[],
  filters: {} as Record<string, unknown>,
}));
vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: unknown[] }) => {
    if (queryKey[2] && Object.keys(queryKey[2] as object).length)
      mock.filters = queryKey[2] as Record<string, unknown>;
    return {
      data: mock.rows,
      isSuccess: true,
      isPending: false,
      isFetching: false,
      refetch: vi.fn(),
    };
  },
}));
vi.mock("../hooks/use-workspace-records", () => ({
  useWorkspaceTeams: () => ({ data: [], isFetching: false }),
}));
vi.mock("./use-code-label", () => ({
  useCodeLabel: () => (_field: string, code: string | null) =>
    code ?? "Belirtilmedi",
}));
import {
  DashboardFailureAnalysis,
  FailureAnalysisSection,
} from "./failure-analysis-section";

function renderReport(dashboard = false) {
  render(
    <MemoryRouter>
      <ConfigProvider theme={{ token: { motion: false } }}>
        {dashboard ? <DashboardFailureAnalysis /> : <FailureAnalysisSection />}
      </ConfigProvider>
    </MemoryRouter>,
  );
  return userEvent.setup();
}
function dataRows() {
  return within(screen.getByRole("table")).getAllByRole("row").slice(1);
}
beforeEach(() => {
  window.localStorage.clear();
  mock.filters = {};
  mock.rows = [
    {
      faultCodeVersion: "legacy-v1",
      reasonCode: "ARZ-01",
      rootCauseCode: "KNK-01",
      resolutionCode: "CZM-01",
      count: 10,
    },
    {
      faultCodeVersion: "legacy-v1",
      reasonCode: "ARZ-01",
      rootCauseCode: "KNK-02",
      resolutionCode: "CZM-02",
      count: 20,
    },
    {
      faultCodeVersion: "legacy-v1",
      reasonCode: "ARZ-02",
      rootCauseCode: "KNK-01",
      resolutionCode: "CZM-03",
      count: 30,
    },
  ].map((row) => ({
    ...row,
    causeCode: null,
    timedCount: row.count,
    completedCount: row.count,
    averageMinutes: 15,
  }));
});
describe("Grafik seçimini geri alma", () => {
  it("Belirtilmedi tek çubuğu seçilir; sağ karttan temizleme bütün çözüm sonuçlarını geri getirir", async () => {
    mock.rows.unshift({
      faultCodeVersion: "edas-v2",
      reasonCode: null,
      causeCode: null,
      rootCauseCode: null,
      resolutionCode: null,
      count: 1602,
      timedCount: 0,
      completedCount: 0,
      averageMinutes: null,
    });
    const user = renderReport();
    await user.click(
      screen.getByRole("button", { name: "Belirtilmedi → Belirtilmedi: 1602" }),
    );
    expect(dataRows()).toHaveLength(1);
    const right = screen
      .getByText("Çözüm Kodlarına Göre Ortalama Müdahale Süresi")
      .closest(".ant-card")!;
    expect(
      within(right as HTMLElement).queryByRole("button", { name: /^CZM-01/ }),
    ).toBeNull();
    await user.click(
      within(right as HTMLElement).getByRole("button", {
        name: "Seçimi temizle",
      }),
    );
    expect(dataRows()).toHaveLength(4);
    expect(
      within(right as HTMLElement).getByRole("button", { name: /^CZM-01/ }),
    ).toBeTruthy();
  });

  it("iki katalogdaki boş neden/kök neden tek seçim olur, bağlı çözüm grafiği ve tablo birlikte daralır", async () => {
    mock.rows.unshift(
      ...["edas-v2", "legacy-v1"].map((faultCodeVersion, index) => ({
        faultCodeVersion,
        reasonCode: index ? " \t" : null,
        causeCode: null,
        rootCauseCode: index ? "" : null,
        resolutionCode: index ? "CZM-04" : null,
        count: index ? 16 : 1602,
        timedCount: 0,
        completedCount: 0,
        averageMinutes: null,
      })),
    );
    const user = renderReport();
    await user.click(
      screen.getByRole("button", { name: "Belirtilmedi → Belirtilmedi: 1618" }),
    );
    expect(dataRows()).toHaveLength(2);
    await user.click(
      screen.getByRole("button", { name: "Belirtilmedi → Belirtilmedi: 1618" }),
    );
    expect(dataRows()).toHaveLength(5);
  });

  it("tek parçalı Diğer çubuğu seçilir; yalnız o nedenin kayıtları ve çözüm grafiği daralır", async () => {
    mock.rows = Array.from({ length: 7 }, (_, i) => ({
      faultCodeVersion: "legacy-v1",
      reasonCode: `ARZ-0${i + 1}`,
      causeCode: null,
      rootCauseCode: `KNK-0${i + 1}`,
      resolutionCode: `CZM-0${i + 1}`,
      count: i + 1,
      timedCount: i + 1,
      completedCount: i + 1,
      averageMinutes: 10,
    }));
    const user = renderReport();
    const bar = screen.getByRole("button", { name: "ARZ-01 → Diğer: 1" });
    expect((bar as HTMLButtonElement).disabled).toBe(false);
    await user.click(bar);
    expect(dataRows()).toHaveLength(1);
    expect(screen.getByRole("button", { name: /^CZM-01/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^CZM-02/ })).toBeNull();
    await user.click(bar);
    expect(dataRows()).toHaveLength(7);
    expect(screen.getByRole("button", { name: /^CZM-02/ })).toBeTruthy();
  });
  it("genel bakıştaki Diğer toplamı kendi üyelerini seçer ve tekrar tıklayınca dağılım geri gelir", async () => {
    mock.rows = Array.from({ length: 8 }, (_, i) => ({
      faultCodeVersion: "legacy-v1",
      reasonCode: `ARZ-0${i + 1}`,
      causeCode: null,
      rootCauseCode: `KNK-0${i + 1}`,
      resolutionCode: null,
      count: i + 1,
      timedCount: 0,
      completedCount: 0,
      averageMinutes: null,
    }));
    const user = renderReport(true);
    const reasons = screen
      .getByText("En Sık Karşılaşılan Arıza Nedenleri")
      .closest(".ant-card")!;
    const roots = screen.getByText("Kök Neden Dağılımı").closest(".ant-card")!;
    const other = within(reasons as HTMLElement).getByRole("button", {
      name: /^Diğer/,
    });
    await user.click(other);
    expect(
      within(roots as HTMLElement).getByRole("button", { name: /^KNK-01/ }),
    ).toBeTruthy();
    expect(
      within(roots as HTMLElement).queryByRole("button", { name: /^KNK-08/ }),
    ).toBeNull();
    await user.click(other);
    expect(
      within(roots as HTMLElement).getByRole("button", { name: /^KNK-08/ }),
    ).toBeTruthy();
  });

  it("seçili bar sağdaki çözüm grafiğini ve tabloyu birlikte daraltır; ikinci tıklama ikisini geri getirir", async () => {
    const user = renderReport();
    expect(dataRows()).toHaveLength(3);
    const bar = screen.getByRole("button", { name: "ARZ-01 → KNK-01: 10" });
    await user.click(bar);
    expect(dataRows()).toHaveLength(1);
    expect(bar.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: /^CZM-01/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^CZM-02/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^CZM-03/ })).toBeNull();
    expect(
      screen.getByRole("button", { name: "ARZ-02 → KNK-01: 30" }),
    ).toBeTruthy();
    await user.click(bar);
    expect(dataRows()).toHaveLength(3);
    expect(bar.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("button", { name: /^CZM-02/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^CZM-03/ })).toBeTruthy();
  });
  it("sağ üst temizleme butonu ve çözüm çubuğunun toggle davranışı başlangıç tablosunu getirir", async () => {
    const user = renderReport();
    await user.click(
      screen.getByRole("button", { name: "ARZ-01 → KNK-01: 10" }),
    );
    const left = screen
      .getByText("Neden → Kök Neden Kırılımı")
      .closest(".ant-card")!;
    await user.click(
      within(left as HTMLElement).getByRole("button", {
        name: "Seçimi temizle",
      }),
    );
    expect(dataRows()).toHaveLength(3);
    const solution = screen.getByRole("button", { name: /^CZM-01/ });
    await user.click(solution);
    expect(dataRows()).toHaveLength(1);
    await user.click(solution);
    expect(dataRows()).toHaveLength(3);
  });
  it("tüm filtreleri temizlemek tarih aralığını bu aya ve grafiği seçimsiz duruma döndürür", async () => {
    const user = renderReport();
    await user.click(screen.getByRole("button", { name: "Son 3 Ay" }));
    await user.click(
      screen.getByRole("button", { name: "ARZ-01 → KNK-01: 10" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Filtreleri temizle" }),
    );
    expect(dataRows()).toHaveLength(3);
    expect(mock.filters.from).toBe(dayjs().startOf("month").toISOString());
    expect(mock.filters.to).toBe(
      dayjs().add(1, "month").startOf("month").toISOString(),
    );
    expect(screen.queryByRole("button", { name: "Seçimi temizle" })).toBeNull();
  });
  it("genel bakış kök neden seçimi ayrı temizleme düğmesiyle kaldırılır", async () => {
    const user = renderReport(true);
    const rootCard = screen
      .getByText("Kök Neden Dağılımı")
      .closest(".ant-card")!;
    const button = within(rootCard as HTMLElement).getByRole("button", {
      name: /^KNK-01/,
    });
    await user.click(button);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    await user.click(
      within(rootCard as HTMLElement).getByRole("button", {
        name: "Seçimi temizle",
      }),
    );
    expect(button.getAttribute("aria-pressed")).toBe("false");
  });
});
