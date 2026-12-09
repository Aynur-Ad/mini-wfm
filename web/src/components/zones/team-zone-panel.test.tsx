import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConfigProvider, message } from "antd";
import { AxiosError } from "axios";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TeamZonePanel from "./team-zone-panel";
import { allZonesKey, teamZoneKey } from "../../api/zones.api";
import type { TeamZone } from "../../api/zones.api";
import type { ZonePolygon } from "../../utils/zone-geometry";
const api = vi.hoisted(() => ({
  get: vi.fn(),
  all: vi.fn(),
  put: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("../../api/zones.api", async (original) => ({
  ...(await original<typeof import("../../api/zones.api")>()),
  getTeamZone: api.get,
  getZones: api.all,
  putTeamZone: api.put,
  deleteTeamZone: api.remove,
}));
const area: ZonePolygon = {
  type: "Polygon",
  coordinates: [
    [
      [29, 41],
      [29.01, 41],
      [29.01, 41.01],
      [29, 41],
    ],
  ],
};
const changed: ZonePolygon = {
  type: "Polygon",
  coordinates: [
    [
      [29.02, 41],
      [29.03, 41],
      [29.03, 41.01],
      [29.02, 41],
    ],
  ],
};
vi.mock("./zone-editor-map", () => ({
  ZoneEditorMap: ({
    value,
    onChange,
    canManage,
    disabled,
    otherZones,
    onDrawingChange,
  }: {
    value: ZonePolygon | null;
    onChange: (area: ZonePolygon | null) => void;
    canManage: boolean;
    disabled: boolean;
    otherZones: TeamZone[];
    onDrawingChange: (drawing: boolean) => void;
  }) => (
    <>
      <output data-testid="drawing">{JSON.stringify(value)}</output>
      <output data-testid="other-zones">
        {JSON.stringify(otherZones.map((zone) => zone.teamId))}
      </output>
      {canManage && (
        <>
          <button onClick={() => onDrawingChange(true)}>Çizime başla</button>
          <button onClick={() => onDrawingChange(false)}>Çizimi bitir</button>
        </>
      )}
      {canManage && (
        <button disabled={disabled} onClick={() => onChange(changed)}>
          Yeni çizim
        </button>
      )}
    </>
  ),
}));
let client: QueryClient, server: TeamZone | null;
const saved: TeamZone = {
  id: 1,
  teamId: 7,
  teamName: "Batı",
  area,
  createdAt: "2026-12-09",
  updatedAt: "2026-12-09",
};
function setup(admin = true) {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  render(
    <QueryClientProvider client={client}>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <TeamZonePanel teamId={7} canManage={admin} />
      </ConfigProvider>
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), invalidate };
}
const drawing = () => JSON.parse(screen.getByTestId("drawing").textContent!);
beforeEach(() => {
  vi.resetAllMocks();
  server = saved;
  api.get.mockImplementation(async () => server);
  api.all.mockImplementation(async () => [
    ...(server ? [server] : []),
    { ...saved, id: 2, teamId: 8, teamName: "Doğu" },
  ]);
  api.put.mockImplementation(async (_id: number, value: ZonePolygon) => {
    server = { ...saved, area: value };
    return server;
  });
  api.remove.mockImplementation(async () => {
    server = null;
  });
  vi.spyOn(message, "success").mockImplementation(() => undefined as never);
});
afterEach(() => {
  cleanup();
  client?.clear();
  vi.restoreAllMocks();
});
describe("Ekip bölgesi kayıt akışı", () => {
  it("başlangıçta kayıtlı çizimi ve yalnızca diğer ekiplerin bölgelerini gösterir", async () => {
    setup();
    await screen.findByTestId("drawing");
    expect(drawing()).toEqual(area);
    expect(screen.getByTestId("other-zones").textContent).toBe("[8]");
    expect(screen.getByRole("button", { name: "Kaydet" })).toHaveProperty(
      "disabled",
      true,
    );
  });
  it("taslağı kaydeder; bölge katmanını ve iş emri detaylarını günceller", async () => {
    const { user, invalidate } = setup();
    await user.click(await screen.findByRole("button", { name: "Yeni çizim" }));
    await user.click(screen.getByRole("button", { name: "Kaydet" }));
    await waitFor(() => expect(message.success).toHaveBeenCalled());
    expect(api.put).toHaveBeenCalledWith(7, changed);
    expect(drawing()).toEqual(changed);
    expect(client.getQueryData(teamZoneKey(7))).toMatchObject({
      area: changed,
    });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["team-zones"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["work-orders"] });
  });
  it.each([400, 409])(
    "%i hatasında mesaj gösterir ve taslağı korur",
    async (status) => {
      const text =
        status === 409
          ? "Bölge, Doğu ekibinin bölgesiyle çakışıyor"
          : "Poligon geçersiz";
      api.put.mockRejectedValue(
        new AxiosError(text, String(status), undefined, undefined, {
          status,
          data: { message: text },
        } as never),
      );
      const { user } = setup();
      await user.click(
        await screen.findByRole("button", { name: "Yeni çizim" }),
      );
      await user.click(screen.getByRole("button", { name: "Kaydet" }));
      expect(await screen.findByText(text)).toBeTruthy();
      expect(drawing()).toEqual(changed);
      expect(screen.getByText("Kaydedilmemiş değişiklikler")).toBeTruthy();
      await user.click(
        screen.getByRole("button", { name: "Kaydedilmiş çizime dön" }),
      );
      expect(drawing()).toEqual(area);
    },
  );
  it("yeni çizim tamamlanmadan önceki taslağı kaydetmeye veya silmeye izin vermez", async () => {
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: "Yeni çizim" }));
    await user.click(screen.getByRole("button", { name: "Çizime başla" }));
    expect(screen.getByRole("button", { name: "Kaydet" })).toHaveProperty(
      "disabled",
      true,
    );
    expect(screen.getByRole("button", { name: "Bölgeyi sil" })).toHaveProperty(
      "disabled",
      true,
    );
    await user.click(screen.getByRole("button", { name: "Çizimi bitir" }));
    expect(screen.getByRole("button", { name: "Kaydet" })).toHaveProperty(
      "disabled",
      false,
    );
    expect(api.put).not.toHaveBeenCalled();
  });
  it("arka planda sunucu yenilendiğinde kaydedilmemiş çizimi silmez", async () => {
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: "Yeni çizim" }));
    server = {
      ...saved,
      area: {
        ...area,
        coordinates: [
          [
            [29.1, 41],
            [29.2, 41],
            [29.2, 41.1],
            [29.1, 41],
          ],
        ],
      },
    };
    await act(async () => {
      await client.invalidateQueries({ queryKey: allZonesKey });
      await client.invalidateQueries({ queryKey: teamZoneKey(7) });
    });
    expect(drawing()).toEqual(changed);
  });
  it("bölge silme onayı sonrası ekibin çizimi kaldırılır", async () => {
    const { user } = setup();
    await user.click(
      await screen.findByRole("button", { name: "Bölgeyi sil" }),
    );
    await user.click(await screen.findByRole("button", { name: "Sil" }));
    await waitFor(() => expect(api.remove).toHaveBeenCalledWith(7));
    await waitFor(() => expect(drawing()).toBeNull());
    expect(client.getQueryData(teamZoneKey(7))).toBeNull();
  });
  it("okuma rolünde kayıt, silme ve çizim araçları yoktur", async () => {
    setup(false);
    await screen.findByTestId("drawing");
    expect(drawing()).toEqual(area);
    expect(screen.queryByRole("button", { name: "Kaydet" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Bölgeyi sil" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Yeni çizim" })).toBeNull();
  });
  it("bölgesi olmayan ekip null yanıtını karşılar", async () => {
    server = null;
    setup();
    await screen.findByTestId("drawing");
    expect(drawing()).toBeNull();
    expect(
      screen.getByText("Bu ekip için henüz bölge tanımlanmadı."),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Bölgeyi sil" })).toBeNull();
  });
  it("ekip bölgesi yüklenemiyorsa çizime izin vermeden yeniden deneme sunar", async () => {
    api.get.mockRejectedValueOnce(new Error("offline"));
    const { user } = setup();
    expect(await screen.findByText("Bölge yüklenemedi")).toBeTruthy();
    expect(screen.queryByTestId("drawing")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Yenile" }));
    expect(await screen.findByTestId("drawing")).toBeTruthy();
  });
});
