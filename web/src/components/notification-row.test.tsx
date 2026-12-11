import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { NotificationRow } from "./notification-row";
const item = {
  id: 8,
  type: "workOrderOverdue",
  title: "İş emri gecikti",
  body: "IE-2026-00018 numaralı iş emrinin süresi doldu.",
  createdAt: "2026-12-10T10:00:00.000Z",
  readAt: null,
};
it("okunmamış satır türü ve durumu metinle açıklar; tek düğme klavyeyle açılır", async () => {
  const open = vi.fn();
  const view = render(
    <ul>
      <NotificationRow item={item} wholeRow onOpen={open} />
    </ul>,
  );
  expect(screen.getByText("Gecikme bildirimi")).toBeTruthy();
  expect(screen.getByText("Okunmadı")).toBeTruthy();
  expect(screen.getByText("IE-2026-00018")).toBeTruthy();
  expect(view.container.querySelector("time")?.getAttribute("datetime")).toBe(
    item.createdAt,
  );
  expect(view.container.querySelector(".is-unread")).toBeTruthy();
  expect(screen.getAllByRole("button")).toHaveLength(1);
  const user = userEvent.setup();
  await user.tab();
  await user.keyboard("{Enter}");
  expect(open).toHaveBeenCalledTimes(1);
});
it("okunmuş satırda nokta yoktur; işlem sürerken yeniden açılamaz", async () => {
  const open = vi.fn();
  const view = render(
    <ul>
      <NotificationRow
        item={{ ...item, readAt: item.createdAt }}
        wholeRow
        busy
        onOpen={open}
      />
    </ul>,
  );
  expect(screen.getByText("Okundu")).toBeTruthy();
  expect(view.container.querySelector(".notice-unread-dot")).toBeNull();
  const button = screen.getByRole("button");
  expect(button.getAttribute("aria-busy")).toBe("true");
  await userEvent.setup().click(button);
  expect(open).not.toHaveBeenCalled();
});
it("personel satırında desteklenmeyen okunma durumu üretilmez ve mevcut detay aksiyonu korunur", async () => {
  const staff = {
    id: item.id,
    type: item.type,
    title: item.title,
    body: item.body,
    createdAt: item.createdAt,
  };
  const open = vi.fn();
  render(
    <ul>
      <NotificationRow item={staff} onOpen={open} />
    </ul>,
  );
  expect(screen.queryByText("Okundu")).toBeNull();
  expect(screen.queryByText("Okunmadı")).toBeNull();
  await userEvent
    .setup()
    .click(screen.getByRole("button", { name: "İş emrini aç" }));
  expect(open).toHaveBeenCalledTimes(1);
});
