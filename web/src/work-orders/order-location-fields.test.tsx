import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConfigProvider } from "antd";
import { AxiosError } from "axios";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OrderForm } from "./order-form";
import { geocodeAddress } from "../api/geocode";
import type { WorkOrder } from "./work-orders";
import type { GeoPoint } from "../utils/location";

vi.mock("./fault-code-fields", () => ({ FaultCodeFields: () => null }));
vi.mock("../api/geocode", () => ({ geocodeAddress: vi.fn() }));
// Haritanın gerçek tıklama/sürükleme davranışı location-picker-map.test.tsx'te test edilir.
vi.mock("../components/map/location-picker-map", () => ({
  LocationPickerMap: ({
    value,
    focus,
    onChange,
    disabled,
  }: {
    value: GeoPoint | null;
    focus: GeoPoint | null;
    onChange: (point: GeoPoint) => void;
    disabled: boolean;
  }) => (
    <>
      <output data-testid="map-point">{JSON.stringify(value)}</output>
      <output data-testid="map-focus">{JSON.stringify(focus)}</output>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange({ lat: 41.04, lng: 29.01 })}
      >
        Haritada nokta seç
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onChange({ lat: 50, lng: 29 })}
      >
        Türkiye dışında nokta seç
      </button>
    </>
  ),
}));

const result = {
  label: "Taksim, Beyoğlu, İstanbul",
  location: { lat: 41.037, lng: 28.9857 },
};
const order: WorkOrder = {
  id: 1,
  code: "IE-1",
  title: "Konum testi",
  description: null,
  priority: "HIGH",
  status: "OPEN",
  teamId: null,
  version: 1,
  dueAt: "2099-01-02T09:00:00.000Z",
  location: result.location,
  address: result.label,
};
function setup(
  original = order,
  save = vi.fn().mockResolvedValue(undefined),
  pending = false,
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const view = render(
    <QueryClientProvider client={client}>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <MemoryRouter>
          <OrderForm
            order={original}
            pending={pending}
            onSave={save}
            onClose={vi.fn()}
          />
        </MemoryRouter>
      </ConfigProvider>
    </QueryClientProvider>,
  );
  return {
    save,
    close: () => {
      view.unmount();
      client.clear();
    },
  };
}
beforeEach(() =>
  vi
    .mocked(geocodeAddress)
    .mockReset()
    .mockResolvedValue({ results: [result], source: "provider" }),
);

describe("location fields in work order form", () => {
  it("selects an address suggestion, synchronizes the pin and focus, and saves both fields", async () => {
    const { save, close } = setup({ ...order, location: null, address: null });
    const user = userEvent.setup();
    await user.type(
      screen.getByRole("combobox", { name: "Adres ara" }),
      "Taksim",
    );
    const labels = await screen.findAllByText(result.label);
    const option = labels.find((element) =>
      element.closest(".ant-select-item-option"),
    );
    expect(option).toBeTruthy();
    fireEvent.click(option!);
    await waitFor(() =>
      expect((screen.getByLabelText("Adres") as HTMLInputElement).value).toBe(
        result.label,
      ),
    );
    expect(screen.getByTestId("map-point").textContent).toBe(
      JSON.stringify(result.location),
    );
    expect(screen.getByTestId("map-focus").textContent).toBe(
      JSON.stringify(result.location),
    );
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({
          location: result.location,
          address: result.label,
        }),
      ),
    );
    expect(geocodeAddress).toHaveBeenCalledTimes(1);
    close();
  });
  it("preserves the original point and address when only the title changes", async () => {
    const { save, close } = setup();
    fireEvent.change(screen.getByLabelText("Başlık"), {
      target: { value: "Yeni başlık" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Yeni başlık",
          location: result.location,
          address: result.label,
        }),
      ),
    );
    expect(geocodeAddress).not.toHaveBeenCalled();
    close();
  });
  it("removes a location and its address explicitly with null values", async () => {
    const { save, close } = setup();
    fireEvent.click(
      await screen.findByRole("button", { name: "Konumu kaldır" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({ location: null, address: null }),
      ),
    );
    expect(screen.getByTestId("map-point").textContent).toBe("null");
    close();
  });
  it("shows the backend country-boundary error under the location field and recovers after correction", async () => {
    const error = Object.assign(new AxiosError("400"), {
      response: {
        status: 400,
        data: { message: ["location.lat.Konum Türkiye sınırları dışında"] },
      },
    });
    const save = vi
      .fn()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(undefined);
    const { close } = setup(order, save);
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    const message = await screen.findByText("Konum Türkiye sınırları dışında");
    expect(message.closest(".ant-form-item-explain-error")).toBeTruthy();
    fireEvent.click(
      await screen.findByRole("button", { name: "Haritada nokta seç" }),
    );
    await waitFor(() =>
      expect(screen.queryByText("Konum Türkiye sınırları dışında")).toBeNull(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(save.mock.calls[1][0]).toMatchObject({
      location: { lat: 41.04, lng: 29.01 },
      address: null,
    });
    close();
  });
  it("validates out-of-country clicks without sending a save request", async () => {
    const { save, close } = setup();
    fireEvent.click(
      await screen.findByRole("button", { name: "Türkiye dışında nokta seç" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Kaydet" }));
    await screen.findByText("Konum Türkiye sınırları dışında");
    expect(save).not.toHaveBeenCalled();
    close();
  });
  it("disables location and address controls while saving", async () => {
    const { close } = setup(order, vi.fn(), true);
    expect(
      (screen.getByRole("combobox", { name: "Adres ara" }) as HTMLInputElement)
        .disabled,
    ).toBe(true);
    expect(
      (
        (await screen.findByRole("button", {
          name: "Haritada nokta seç",
        })) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    expect(
      (
        screen.getByRole("button", {
          name: "Konumu kaldır",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
    close();
  });
  it("selects a suggestion with the keyboard without submitting the work order", async () => {
    const { save, close } = setup({ ...order, location: null, address: null });
    const user = userEvent.setup();
    await user.type(
      screen.getByRole("combobox", { name: "Adres ara" }),
      "Taksim",
    );
    await screen.findAllByText(result.label);
    const input = screen.getByRole("combobox", { name: "Adres ara" });
    fireEvent.keyDown(input, {
      key: "ArrowDown",
      code: "ArrowDown",
      keyCode: 40,
      which: 40,
    });
    fireEvent.keyDown(input, {
      key: "Enter",
      code: "Enter",
      keyCode: 13,
      which: 13,
    });
    await waitFor(() =>
      expect((screen.getByLabelText("Adres") as HTMLInputElement).value).toBe(
        result.label,
      ),
    );
    expect(save).not.toHaveBeenCalled();
    close();
  });
});
