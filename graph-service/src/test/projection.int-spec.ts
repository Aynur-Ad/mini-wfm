import { GraphQueries } from "../queries.js";
import { beforeAll, afterAll, it, expect } from "vitest";
import { GenericContainer, Wait } from "testcontainers";
import type { StartedTestContainer } from "testcontainers";
import { ConfigService } from "@nestjs/config";
import { Neo4j } from "../neo4j.js";
import { Projection } from "../projection.js";
import type { InventoryEvent } from "../projection.js";
let container: StartedTestContainer, neo: Neo4j, p: Projection;
beforeAll(async () => {
  container = await new GenericContainer("neo4j:5.26-community")
    .withEnvironment({ NEO4J_AUTH: "neo4j/test_password" })
    .withExposedPorts(7474)
    .withWaitStrategy(Wait.forHttp("/", 7474))
    .withStartupTimeout(180000)
    .start();
  neo = new Neo4j(
    new ConfigService({
      NEO4J_URL: `http://${container.getHost()}:${container.getMappedPort(7474)}`,
      NEO4J_USER: "neo4j",
      NEO4J_PASSWORD: "test_password",
    }),
  );
  p = new Projection(neo);
  await neo.constraints();
});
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
it("BOM, impact, directed substitutes and fastest bounded transfer paths", async () => {
  await neo.run([
    { statement: "MATCH(n) DETACH DELETE n" },
    {
      statement: `CREATE (a:Warehouse {id:1,code:'ARAC-1',type:'VEHICLE',active:true}),(k:Warehouse {id:2,code:'BOLGE-K',active:true}),(b:Warehouse {id:3,code:'BOLGE-B',active:true}),(m:Warehouse {id:4,code:'MERKEZ',active:true}),(t:Team {id:1}) CREATE(t)-[:USES]->(a),(m)-[:SHIPS_TO {hours:4}]->(k),(m)-[:SHIPS_TO {hours:4}]->(b),(b)-[:SHIPS_TO {hours:2}]->(k),(k)-[:SHIPS_TO {hours:1}]->(a),(m)-[:SHIPS_TO {hours:6}]->(a) CREATE (n:Material {id:1,code:'KNK-01',unit:'PIECE',isKit:false,active:true}),(e:Material {id:2,code:'EK-01',unit:'PIECE',isKit:false,active:true}),(x:Material {id:3,code:'EK-02',unit:'PIECE',isKit:false,active:true}),(f:Material {id:4,code:'FBR-01',unit:'METER',isKit:false,active:true}),(kit:Material {id:5,code:'KIT-KNK',unit:'PIECE',isKit:true,active:true}),(big:Material {id:6,code:'KIT-FBR',unit:'PIECE',isKit:true,active:true}) CREATE (kit)-[:CONTAINS {qty:4}]->(n),(kit)-[:CONTAINS {qty:1}]->(e),(big)-[:CONTAINS {qty:2}]->(kit),(big)-[:CONTAINS {qty:50}]->(f),(e)-[:CAN_BE_REPLACED_BY]->(x),(k)-[:HOLDS {qty:5,version:1}]->(x),(b)-[:HOLDS {qty:5,version:1}]->(e),(m)-[:HOLDS {qty:5,version:1}]->(e) CREATE (o:WorkOrder {id:12,code:'IE-12'}),(v:WorkOrder {id:15,code:'IE-15'}),(z:WorkOrder {id:20,code:'IE-20'}) CREATE (o)-[:NEEDS {qty:1}]->(big),(v)-[:NEEDS {qty:3}]->(n),(z)-[:NEEDS {qty:2}]->(e)`,
    },
  ]);
  await p.apply({
    kind: "workOrderMaterialsChanged",
    key: "order:9",
    version: 1,
    data: {
      id: 9,
      code: "IE-9",
      status: "COMPLETED",
      materials: [{ id: 5, qty: 1 }],
    },
  });
  const q = new GraphQueries(neo);
  const bom = await q.bom(6);
  const { explodeKit } = await import(
    new URL(
      "../../../workforce-service/src/inventory/calc/explode-kit.ts",
      import.meta.url,
    ).href
  );
  expect(
    (bom.leaves as { materialId: number; quantity: number }[])
      .map(({ materialId, quantity }) => ({ materialId, quantity }))
      .sort((a, b) => a.materialId - b.materialId),
  ).toEqual(
    explodeKit(
      6,
      1,
      new Map([
        [
          5,
          [
            { componentId: 1, quantity: 4 },
            { componentId: 2, quantity: 1 },
          ],
        ],
        [
          6,
          [
            { componentId: 5, quantity: 2 },
            { componentId: 4, quantity: 50 },
          ],
        ],
      ]),
    ),
  );
  expect(bom.leaves).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ materialId: 1, quantity: 8 }),
      expect.objectContaining({ materialId: 2, quantity: 2 }),
      expect.objectContaining({ materialId: 4, quantity: 50 }),
    ]),
  );
  const impact = await q.impact(1);
  expect(impact.kits).toEqual([
    expect.objectContaining({ materialId: 5, steps: 1 }),
    expect.objectContaining({ materialId: 6, steps: 2 }),
  ]);
  expect(impact.totalQuantity).toBe(11);
  const result = await q.sources(20, 1);
  expect(result.needs).toEqual([
    expect.objectContaining({
      missing: 2,
      sources: [
        expect.objectContaining({
          warehouseCode: "BOLGE-K",
          isSubstitute: true,
          substituteSteps: 1,
          hours: 1,
        }),
        expect.objectContaining({
          warehouseCode: "BOLGE-B",
          isSubstitute: false,
          substituteSteps: 0,
          hours: 3,
        }),
        expect.objectContaining({
          warehouseCode: "MERKEZ",
          isSubstitute: false,
          substituteSteps: 0,
          hours: 5,
        }),
      ],
    }),
  ]);
  await neo.run([
    { statement: `MATCH (:Warehouse {id:2})-[r:HOLDS]->() SET r.qty=1` },
  ]);
  expect((await q.sources(20, 1)).needs).toEqual([
    expect.objectContaining({
      sources: expect.not.arrayContaining([
        expect.objectContaining({ warehouseCode: "BOLGE-K" }),
      ]),
    }),
  ]);
  await neo.run([
    {
      statement: `MATCH (a:Warehouse {id:1}),(e:Material {id:2}) CREATE(a)-[:HOLDS {qty:1,version:1}]->(e)`,
    },
  ]);
  expect((await q.sources(20, 1)).needs).toEqual([
    expect.objectContaining({
      missing: 1,
      sources: expect.arrayContaining([
        expect.objectContaining({ warehouseCode: "BOLGE-K" }),
      ]),
    }),
  ]);
  await neo.run([
    { statement: `MATCH (:Warehouse {id:1})-[r:HOLDS]->() SET r.qty=2` },
  ]);
  expect((await q.sources(20, 1)).needs).toEqual([
    expect.objectContaining({ missing: 0, sources: [] }),
  ]);
});

it("counts only directed substitution edges, excluding stock edges and paths over two steps", async () => {
  await neo.run([
    { statement: "MATCH(n) DETACH DELETE n" },
    {
      statement: `
        CREATE (team:Team {id:1}),
          (vehicle:Warehouse {id:201,code:'ARAC',type:'VEHICLE',active:true}),
          (source:Warehouse {id:202,code:'DEPO',active:true}),
          (original:Material {id:101,code:'ASIL',unit:'PIECE',isKit:false,active:true}),
          (first:Material {id:102,code:'IKAME-1',unit:'PIECE',isKit:false,active:true}),
          (second:Material {id:103,code:'IKAME-2',unit:'PIECE',isKit:false,active:true}),
          (reverse:Material {id:104,code:'TERS',unit:'PIECE',isKit:false,active:true}),
          (third:Material {id:105,code:'IKAME-3',unit:'PIECE',isKit:false,active:true}),
          (order:WorkOrder {id:301,code:'IE-301'})
        CREATE (team)-[:USES]->(vehicle),
          (source)-[:SHIPS_TO {hours:1}]->(vehicle),
          (order)-[:NEEDS {qty:2}]->(original),
          (original)-[:CAN_BE_REPLACED_BY]->(first),
          (first)-[:CAN_BE_REPLACED_BY]->(second),
          (second)-[:CAN_BE_REPLACED_BY]->(third),
          (reverse)-[:CAN_BE_REPLACED_BY]->(original),
          (source)-[:HOLDS {qty:5}]->(original),
          (source)-[:HOLDS {qty:5}]->(first),
          (source)-[:HOLDS {qty:5}]->(second),
          (source)-[:HOLDS {qty:5}]->(reverse),
          (source)-[:HOLDS {qty:5}]->(third)
      `,
    },
  ]);
  const result = await new GraphQueries(neo).sources(301, 1);
  expect(result.needs).toEqual([
    expect.objectContaining({
      missing: 2,
      sources: [
        expect.objectContaining({
          materialId: 101,
          warehouseId: 202,
          isSubstitute: false,
          substituteSteps: 0,
          hours: 1,
        }),
        expect.objectContaining({
          materialId: 102,
          warehouseId: 202,
          isSubstitute: true,
          substituteSteps: 1,
          hours: 1,
        }),
        expect.objectContaining({
          materialId: 103,
          warehouseId: 202,
          isSubstitute: true,
          substituteSteps: 2,
          hours: 1,
        }),
      ],
    }),
  ]);
});

it("combines overlapping kit leaves once and ranks equal-time substitutes by warehouse code", async () => {
  await neo.run([
    { statement: "MATCH (n) DETACH DELETE n" },
    {
      statement: `
      CREATE (o:WorkOrder {id:1}), (t:Team {id:1}),
        (v:Warehouse {id:1,active:true}), (a:Warehouse {id:2,code:'A',active:true}),
        (b:Warehouse {id:3,code:'B',active:true}),
        (kit:Material {id:10,isKit:true}),
        (m:Material {id:11,code:'M',active:true,isKit:false,unit:'PIECE'}),
        (x:Material {id:12,code:'X',active:true,isKit:false,unit:'PIECE'}),
        (y:Material {id:13,code:'Y',active:true,isKit:false,unit:'PIECE'}),
        (t)-[:USES]->(v), (o)-[:NEEDS {qty:2}]->(kit),
        (kit)-[:CONTAINS {qty:4}]->(m), (o)-[:NEEDS {qty:3}]->(m),
        (m)-[:CAN_BE_REPLACED_BY]->(x)-[:CAN_BE_REPLACED_BY]->(y),
        (a)-[:SHIPS_TO {hours:1}]->(v), (b)-[:SHIPS_TO {hours:1}]->(v),
        (v)-[:HOLDS {qty:1}]->(m), (b)-[:HOLDS {qty:10}]->(m),
        (b)-[:HOLDS {qty:10}]->(x), (a)-[:HOLDS {qty:10}]->(y)`,
    },
  ]);
  const result = await new GraphQueries(neo).sources(1, 1);
  expect(result.needs).toEqual([
    expect.objectContaining({
      materialId: 11,
      required: 11,
      available: 1,
      missing: 10,
      sources: [
        expect.objectContaining({ materialId: 11, warehouseCode: "B" }),
        expect.objectContaining({ materialId: 13, warehouseCode: "A" }),
        expect.objectContaining({ materialId: 12, warehouseCode: "B" }),
      ],
    }),
  ]);
});
