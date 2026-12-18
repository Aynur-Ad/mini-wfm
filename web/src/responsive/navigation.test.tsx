import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, afterEach } from "vitest";
import { CompactTable, FilterToggle } from "./compact-table";
import { MenuPopover } from "./menu-popover";
import { DateRangeControl } from "../components/column-menu";
import { useReturnFocus } from "./use-return-focus";

function Actions() {
  const [open, set] = useState(false);
  return (
    <MenuPopover
      trigger="click"
      open={open}
      onOpenChange={set}
      content={
        <>
          <button>Düzenle</button>
          <button>Sil</button>
        </>
      }
    >
      <button>İşlemler</button>
    </MenuPopover>
  );
}
function Panel({ close }: { close: () => void }) {
  useReturnFocus();
  return <button onClick={close}>Vazgeç</button>;
}
function Dialog() {
  const [open, set] = useState(false);
  return (
    <>
      <button onClick={() => set(true)}>Üye Ekle</button>
      {open && <Panel close={() => set(false)} />}
    </>
  );
}
afterEach(() => vi.restoreAllMocks());
describe("Dar ekran ve klavye kullanımı", () => {
  it("menüyü ilk işlemden başlatır ve Escape ile odağı geri verir", async () => {
    const user = userEvent.setup();
    render(<Actions />);
    const button = screen.getByText("İşlemler");
    button.focus();
    await user.keyboard("{Enter}");
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByText("Düzenle")),
    );
    await user.tab();
    expect(document.activeElement).toBe(screen.getByText("Sil"));
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(button);
  });
  it("pencere kaldırıldığında odak açan düğmeye döner", async () => {
    const user = userEvent.setup();
    render(<Dialog />);
    const trigger = screen.getByText("Üye Ekle");
    await user.click(trigger);
    await user.click(screen.getByText("Vazgeç"));
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });
  it("başlangıç ve bitiş için farklı erişilebilir adlar kullanır", () => {
    render(<DateRangeControl label="Oluşturulma" onChange={() => {}} />);
    expect(screen.getByLabelText("Oluşturulma · Başlangıç tarihi")).not.toBe(
      screen.getByLabelText("Oluşturulma · Bitiş tarihi"),
    );
  });
  it("dar ekranda seçim ve sütun etiketlerini korur", async () => {
    const media = window.matchMedia("(max-width: 900px)");
    vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
      ...media,
      matches: query === "(max-width: 900px)",
    }));
    const user = userEvent.setup();
    const { container } = render(
      <>
        <FilterToggle count={2} />
        <CompactTable
          selectionLabel="Ece Kaya"
          columns={[
            { title: "Ad Soyad", dataIndex: "name" },
            {
              title: <button>İşlemler</button>,
              fixed: "right",
              render: () => <input aria-label="Seç" type="radio" />,
            },
          ]}
          dataSource={[{ key: 1, name: "Ece Kaya" }]}
          pagination={false}
        />
      </>,
    );
    const toggle = screen.getByRole("button", { name: /Filtreler/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.textContent).toContain("(2)");
    await user.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(
      container.querySelector(".compact-identity")?.getAttribute("data-label"),
    ).toBe("Ad Soyad");
    expect(screen.getAllByRole("radio")).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "İşlemler" })).toHaveLength(1);
  });
});
