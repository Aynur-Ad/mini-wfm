import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfigProvider, Table } from "antd";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { useTableView } from "../hooks/use-table-view";
import { useOrderFields } from "../hooks/use-table-fields";
import { priorityVisuals } from "../work-orders/priority-visuals";
import { priorityLabels } from "../work-orders/work-orders";
import type { WorkOrderListItem, Priority } from "../work-orders/work-orders";

const records = (Object.keys(priorityVisuals) as Priority[]).map(
  (priority, id) => ({ id, priority }),
) as WorkOrderListItem[];
function Harness() {
  const fields = useOrderFields([]);
  const view = useTableView(records, fields, []);
  return (
    <>
      <Table
        rowKey="id"
        pagination={false}
        dataSource={view.rows}
        columns={view.decorate([
          { key: "priority", title: "Öncelik", dataIndex: "priority" },
        ])}
      />
      <output data-testid="values">
        {view.rows.map((row) => row.priority).join(",")}
      </output>
    </>
  );
}
beforeEach(() => window.localStorage.clear());
describe("Öncelik sütun menüsü", () => {
  it("gerçek tablo filtresinde dört PNG görünür; arama, seçim, sıralama ve temizleme korunur", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ConfigProvider theme={{ token: { motion: false } }}>
          <Harness />
        </ConfigProvider>
      </MemoryRouter>,
    );
    await user.click(
      screen.getByRole("button", { name: "Öncelik sütun menüsü" }),
    );
    const list = screen.getByRole("group", { name: "Öncelik · Seçenekler" });
    expect(list.querySelectorAll("img")).toHaveLength(4);
    for (const priority of Object.keys(priorityVisuals) as Priority[]) {
      const checkbox = within(list).getByRole("checkbox", {
        name: priorityLabels[priority],
      });
      expect(
        checkbox.closest("label")?.querySelector("img")?.getAttribute("src"),
      ).toBe(priorityVisuals[priority].icon);
    }
    await user.click(within(list).getByRole("checkbox", { name: "Acil" }));
    expect(screen.getByTestId("values").textContent).not.toContain("URGENT");
    await user.type(
      screen.getByRole("textbox", { name: "Öncelik · Seçeneklerde ara" }),
      "Yüksek",
    );
    expect(within(list).getAllByRole("checkbox")).toHaveLength(1);
    expect(within(list).getByRole("checkbox", { name: "Yüksek" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Sütunu sıfırla" }));
    expect(within(list).getAllByRole("checkbox")).toHaveLength(4);
    expect(screen.getByTestId("values").textContent).toBe(
      "URGENT,HIGH,MEDIUM,LOW",
    );
    await user.click(screen.getByRole("button", { name: "Artan" }));
    expect(screen.getByTestId("values").textContent).toBe(
      "LOW,MEDIUM,HIGH,URGENT",
    );
  });
});
