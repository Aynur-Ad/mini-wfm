import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation, useNavigate } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { MapFilters } from "./map-filters";
import { useMapFilters } from "../../hooks/use-map-filters";

const teams = [
  {
    id: 7,
    name: "Saha Ekibi",
    isActive: true,
    description: null,
    createdAt: "",
    updatedAt: "",
  },
];
function Harness() {
  const { filters, setFilters, resetFilters } = useMapFilters();
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <MapFilters
        filters={filters}
        teams={teams}
        loading={false}
        onChange={setFilters}
        onReset={resetFilters}
      />
      <output data-testid="search">{location.search}</output>
      <output data-testid="filters">{JSON.stringify(filters)}</output>
      <button onClick={() => void navigate(-1)}>Tarayıcı geri</button>
    </>
  );
}
function filters() {
  return JSON.parse(screen.getByTestId("filters").textContent!);
}
async function choose(field: string, label: string) {
  fireEvent.mouseDown(screen.getByRole("combobox", { name: field }));
  const options = await screen.findAllByText(label, { exact: true });
  const option = options.find((element) =>
    element.closest(".ant-select-item-option"),
  );
  expect(option).toBeTruthy();
  fireEvent.click(option!);
}

describe("map filter controls and URL", () => {
  it("selects all four filters, supports multiple statuses and resets while preserving unrelated parameters", async () => {
    render(
      <MemoryRouter initialEntries={["/map?source=demo"]}>
        <Harness />
      </MemoryRouter>,
    );
    await choose("Durum", "Açık");
    await choose("Durum", "Atandı");
    await choose("Öncelik", "Yüksek");
    await choose("Ekip", "Saha Ekibi");
    await userEvent
      .setup()
      .click(screen.getByRole("checkbox", { name: "Yalnızca gecikenler" }));
    await waitFor(() =>
      expect(filters()).toEqual({
        status: ["OPEN", "ASSIGNED"],
        priority: "HIGH",
        teamId: 7,
        overdue: true,
      }),
    );
    const params = new URLSearchParams(
      screen.getByTestId("search").textContent!,
    );
    expect(params.getAll("status")).toEqual(["OPEN", "ASSIGNED"]);
    expect(params.get("priority")).toBe("HIGH");
    expect(params.get("teamId")).toBe("7");
    expect(params.get("overdue")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Filtreleri sıfırla" }));
    await waitFor(() => expect(filters()).toEqual({}));
    expect(screen.getByTestId("search").textContent).toBe("?source=demo");
    expect(
      screen.queryByRole("button", { name: "Filtreleri sıfırla" }),
    ).toBeNull();
  });
  it("restores shared filters and browser-back state; a checkbox can be deselected", async () => {
    render(
      <MemoryRouter
        initialEntries={[
          "/map?status=OPEN&priority=URGENT&teamId=7&overdue=true",
        ]}
      >
        <Harness />
      </MemoryRouter>,
    );
    expect(filters()).toEqual({
      status: ["OPEN"],
      priority: "URGENT",
      teamId: 7,
      overdue: true,
    });
    const checkbox = screen.getByRole("checkbox", {
      name: "Yalnızca gecikenler",
    }) as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
    fireEvent.click(checkbox);
    await waitFor(() => expect(filters().overdue).toBeUndefined());
    fireEvent.click(screen.getByRole("button", { name: "Tarayıcı geri" }));
    await waitFor(() => expect(filters().overdue).toBe(true));
    expect(checkbox.checked).toBe(true);
  });
});
