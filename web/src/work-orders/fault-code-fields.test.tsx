import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Form, ConfigProvider } from "antd";
import { describe, expect, it } from "vitest";
import { FaultCodeFields } from "./fault-code-fields";
import { FaultCodesCard } from "./fault-codes-card";
function renderForm(
  initialValues: Record<string, string | null> = {
    faultCodeVersion: "edas-v2",
  },
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <Form initialValues={initialValues}>
          <FaultCodeFields />
        </Form>
      </ConfigProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}
describe("Kod seçimi arayüzü", () => {
  it("alt alanları kilitler, yalnız çocukları açar ve üst seçim temizlenince tekrar kilitler", async () => {
    const user = renderForm();
    const reason = screen.getByRole("combobox", {
      name: "Neden Kodu",
    });
    const cause = screen.getByRole("combobox", {
      name: "Sebep Kodu",
    });
    const root = screen.getByRole("combobox", {
      name: "Kök Neden Kodu",
    });
    expect(cause).toHaveProperty("disabled", true);
    expect(root).toHaveProperty("disabled", true);
    await user.click(reason);
    await user.click(
      await screen.findByText("ARZ-01 - OG (Orta Gerilim) Şebeke Kesintisi"),
    );
    await waitFor(() => expect(cause).toHaveProperty("disabled", false));
    await user.click(cause);
    await user.click(await screen.findByText("SBP-01 - Yeraltı kablo arızası"));
    await waitFor(() => expect(root).toHaveProperty("disabled", false));
    await user.click(root);
    await user.type(root, "izolasyon");
    await user.click(
      await screen.findByText("KNK-02 - Kablo izolasyon eskimesi"),
    );
    const resolution = screen.getByRole("combobox", {
      name: "Çözüm Kodu",
    });
    await waitFor(() => expect(resolution).toHaveProperty("disabled", false));
    await user.click(resolution);
    await user.click(
      await screen.findByText("CZM-02 - Kablo eki ve izolasyon yenileme"),
    );
    await user.click(reason);
    await user.click(
      await screen.findByText(
        "ARZ-02 - AG (Alçak Gerilim) Şebeke / Branşman Arızası",
      ),
    );
    await waitFor(() => expect(root).toHaveProperty("disabled", true));
    expect(resolution).toHaveProperty("disabled", true);
    await user.click(cause);
    expect(
      await screen.findByText("SBP-05 - Saha dağıtım kutusu arızası"),
    ).toBeTruthy();
    expect(screen.queryByText("SBP-01 - Yeraltı kablo arızası")).toBeNull();
  }, 15000);
  it("eski kayıt etiketini korur ve açık katalog geçişi sunar", async () => {
    render(
      <FaultCodesCard
        order={{ reasonCode: "ARZ-02", faultCodeVersion: "legacy-v1" }}
      />,
    );
    expect(screen.getByText("Dağıtım Trafosu / Pano Arızası")).toBeTruthy();
  });
  it("açık geçiş eski seçimleri temizler ve yeni neden seçimini açar", async () => {
    const user = renderForm({
      faultCodeVersion: "legacy-v1",
      reasonCode: "ARZ-02",
      causeCode: "SBP-04",
      rootCauseCode: "KNK-02",
      resolutionCode: "CZM-05",
    });
    expect(screen.getByRole("combobox", { name: "Neden Kodu" })).toHaveProperty(
      "disabled",
      true,
    );
    await user.click(screen.getByRole("button", { name: "Yeni kataloğa geç" }));
    expect(screen.getByRole("combobox", { name: "Neden Kodu" })).toHaveProperty(
      "disabled",
      false,
    );
    expect(screen.getByRole("combobox", { name: "Sebep Kodu" })).toHaveProperty(
      "disabled",
      true,
    );
  });
  it("kayıt sürerken neden alanı da kilitlenir", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <Form initialValues={{ faultCodeVersion: "edas-v2" }}>
          <FaultCodeFields disabled />
        </Form>
      </QueryClientProvider>,
    );
    expect(screen.getByRole("combobox", { name: "Neden Kodu" })).toHaveProperty(
      "disabled",
      true,
    );
  });
});
