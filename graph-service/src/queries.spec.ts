import { it, expect } from "vitest";
import {
  BOM,
  IMPACT_KITS,
  IMPACT_ORDERS,
  SOURCES,
  GraphQueries,
} from "./queries.js";
import type { Neo4j } from "./neo4j.js";
it("Cypher uses parameters and bounded route/substitute paths", () => {
  for (const q of [BOM, IMPACT_KITS, IMPACT_ORDERS, SOURCES])
    expect(q).toContain("$id");
  expect(SOURCES).toContain("SHIPS_TO*1..4");
  expect(SOURCES).toContain("CAN_BE_REPLACED_BY*0..2");
});
it("Neo4j outage is 503", async () => {
  const q = new GraphQueries({
    run: async () => {
      throw new Error("offline");
    },
  } as unknown as Neo4j);
  await expect(q.bom(1)).rejects.toMatchObject({
    message: "Malzeme ağına şu anda erişilemiyor",
  });
});
