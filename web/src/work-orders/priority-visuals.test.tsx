import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { PriorityTag } from "./order-ui";
import { priorityVisuals } from "./priority-visuals";
import { priorityLabels } from "./work-orders";
import type { Priority } from "./work-orders";

describe("Standart PNG öncelik gösterimi", () => {
  it.each(Object.keys(priorityVisuals) as Priority[])(
    "%s metni, PNG ikonu ve renk eşlemesi birlikte bulunur",
    (priority) => {
      const { container } = render(<PriorityTag priority={priority} />);
      const tag = screen
        .getByText(priorityLabels[priority])
        .closest(".order-chip") as HTMLElement;
      expect(tag.style.getPropertyValue("--state-ink")).toBe(
        priorityVisuals[priority].color,
      );
      expect(container.querySelector("img")?.getAttribute("src")).toBe(
        priorityVisuals[priority].icon,
      );
      expect(container.querySelector("img")?.getAttribute("alt")).toBe("");
      expect(priorityVisuals[priority].icon).toMatch(/\.png/);
    },
  );
});
