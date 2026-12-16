import { beforeAll, afterAll, it, expect } from "vitest";
import type { StartedTestContainer } from "testcontainers";
import type { Neo4j } from "../neo4j.js";
import { startTestNeo4j, NEO4J_SETUP_TIMEOUT } from "./neo4j-test.helper.js";
import { Projection } from "../projection.js";
import type { InventoryEvent } from "../projection.js";
let container: StartedTestContainer, neo: Neo4j, p: Projection;
beforeAll(async () => {
  ({ container, neo } = await startTestNeo4j());
  p = new Projection(neo);
}, NEO4J_SETUP_TIMEOUT);
afterAll(async () => {
  await container?.stop();
});
const stock = (version: number, qty: number): InventoryEvent => ({
  kind: "stockChanged",
  key: "stock:1:2",
  version,
  data: { warehouseId: 1, materialId: 2, qty, version },
});
async function domain() {
  return neo.run([
    {
      statement: `MATCH(n) WHERE NOT n:ProjectionVersion RETURN labels(n),properties(n) ORDER BY labels(n),n.id`,
    },
    {
      statement: `MATCH(a)-[r]->(b) RETURN labels(a),a.id,type(r),properties(r),labels(b),b.id ORDER BY labels(a),a.id,type(r),b.id`,
    },
  ]);
}
it("versions, zero tombstone and rebuild preserve business graph", async () => {
  const defs: InventoryEvent[] = [
    {
      kind: "warehouseChanged",
      key: "warehouse:1",
      version: 1,
      data: {
        id: 1,
        code: "ARAC-1",
        name: "Araç",
        type: "VEHICLE",
        active: true,
        teamId: 1,
        teamName: "Saha Ekibi 1",
        links: [],
      },
    },
    {
      kind: "materialChanged",
      key: "material:2",
      version: 1,
      data: {
        id: 2,
        code: "KNK-01",
        name: "Konnektör",
        unit: "PIECE",
        isKit: false,
        active: true,
        components: [],
        substitutes: [],
      },
    },
  ];
  for (const d of defs) await p.apply(d);
  for (const [version, qty, expected] of [
    [3, 5, 5],
    [5, 2, 2],
    [4, 4, 2],
    [5, 9, 2],
  ] as const) {
    await p.apply(stock(version, qty));
    const [r] = await neo.run([
      { statement: "MATCH ()-[r:HOLDS]->() RETURN r.qty" },
    ]);
    expect(r.data[0].row[0]).toBe(expected);
  }
  const before = await domain();
  await p.rebuild([...defs, stock(5, 2)]);
  expect(await domain()).toEqual(before);
  await p.apply(stock(6, 0));
  await p.apply(stock(4, 5));
  const [r] = await neo.run([
    { statement: "MATCH ()-[r:HOLDS]->() RETURN count(r)" },
  ]);
  expect(r.data[0].row[0]).toBe(0);
});
