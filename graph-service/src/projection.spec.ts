import "reflect-metadata";
import { it, expect } from "vitest";
import { project, validEvent } from "./projection.js";
import { GraphController } from "./graph.controller.js";
it("subscribes to all seven durable event kinds", () => {
  expect(
    Reflect.getMetadata(
      "microservices:pattern",
      GraphController.prototype.event,
    ),
  ).toHaveLength(7);
});
it("validates stock snapshots and parameterizes user fields", () => {
  const e = {
    kind: "stockChanged",
    key: "stock:1:2",
    version: 3,
    data: { warehouseId: 1, materialId: 2, qty: 5, version: 3 },
  };
  expect(validEvent(e)).toBe(true);
  expect(validEvent({ ...e, version: 0 })).toBe(false);
  expect(validEvent({ ...e, data: { ...e.data, qty: -1 } })).toBe(false);
  const statements = project({
    kind: "materialChanged",
    key: "material:1",
    version: 1,
    data: {
      id: 1,
      code: "x' MATCH(n) DELETE n //",
      components: [],
      substitutes: [],
    },
  });
  expect(statements.every((s) => !s.statement.includes("x'"))).toBe(true);
});
