import { Injectable } from "@nestjs/common";
import { Neo4j } from "./neo4j.js";
import type { Statement } from "./neo4j.js";
export interface InventoryEvent {
  kind: string;
  key: string;
  version: number;
  data: Record<string, unknown>;
}
const kinds = [
  "warehouseChanged",
  "warehouseLinksChanged",
  "materialChanged",
  "materialComponentsChanged",
  "materialSubstitutesChanged",
  "stockChanged",
  "workOrderMaterialsChanged",
];
export function validEvent(e: unknown): e is InventoryEvent {
  if (!e || typeof e !== "object") return false;
  const a = e as InventoryEvent;
  if (
    !kinds.includes(a.kind) ||
    typeof a.key !== "string" ||
    !Number.isSafeInteger(a.version) ||
    a.version < 1 ||
    !a.data ||
    typeof a.data !== "object"
  )
    return false;
  const d = a.data,
    integer = (v: unknown) => Number.isSafeInteger(v) && Number(v) > 0,
    qty = (v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= 0;
  if (a.kind === "stockChanged")
    return (
      integer(d.warehouseId) &&
      integer(d.materialId) &&
      qty(d.qty) &&
      a.key === `stock:${Number(d.warehouseId)}:${Number(d.materialId)}`
    );
  if (
    !integer(d.id) ||
    a.key !==
      `${a.kind.startsWith("warehouse") ? "warehouse" : a.kind.startsWith("material") ? "material" : "order"}:${Number(d.id)}`
  )
    return false;
  if (d.deleted === true) return true;
  if (typeof d.code !== "string") return false;
  const array = (v: unknown, quantityField?: string) =>
    Array.isArray(v) &&
    v.every(
      (i) => i && integer(i.id) && (!quantityField || qty(i[quantityField])),
    );
  if (a.kind.startsWith("warehouse"))
    return (
      ["CENTRAL", "REGIONAL", "VEHICLE"].includes(String(d.type)) &&
      array(d.links, "hours") &&
      (d.teamId === null || integer(d.teamId))
    );
  if (a.kind.startsWith("material"))
    return (
      ["PIECE", "METER", "KG"].includes(String(d.unit)) &&
      typeof d.isKit === "boolean" &&
      array(d.components, "qty") &&
      array(d.substitutes)
    );
  return (
    ["OPEN", "ASSIGNED", "IN_PROGRESS", "COMPLETED", "CANCELLED"].includes(
      String(d.status),
    ) && array(d.materials, "qty")
  );
}
export function project(e: InventoryEvent): Statement[] {
  const d = e.data,
    parameters = { d };
  const s = (statement: string): Statement => ({ statement, parameters });
  if (e.kind === "stockChanged")
    return [
      s(
        `MERGE (w:Warehouse {id:$d.warehouseId}) MERGE (m:Material {id:$d.materialId}) WITH w,m OPTIONAL MATCH (w)-[r:HOLDS]->(m) DELETE r WITH w,m WHERE $d.qty>0 CREATE (w)-[:HOLDS {qty:$d.qty,version:$d.version}]->(m)`,
      ),
    ];
  if (e.kind.startsWith("warehouse")) {
    if (d.deleted)
      return [
        s("MATCH (w:Warehouse {id:$d.id}) DETACH DELETE w"),
        s("MATCH (t:Team) WHERE NOT (t)-[:USES]->() DELETE t"),
      ];
    return [
      s(
        `MERGE (w:Warehouse {id:$d.id}) SET w.code=$d.code,w.name=$d.name,w.type=$d.type,w.active=$d.active WITH w OPTIONAL MATCH (w)-[r:SHIPS_TO]->() DELETE r`,
      ),
      s(
        `MATCH (w:Warehouse {id:$d.id}) UNWIND $d.links AS link OPTIONAL MATCH (v:ProjectionVersion {key:'warehouse:'+toString(link.id)}) WITH w,link,v WHERE coalesce(v.deleted,false)=false MERGE (target:Warehouse {id:link.id}) MERGE (w)-[r:SHIPS_TO]->(target) SET r.hours=link.hours`,
      ),
      s(
        `MATCH (w:Warehouse {id:$d.id}) OPTIONAL MATCH ()-[u:USES]->(w) DELETE u WITH w WHERE $d.teamId IS NOT NULL MERGE (t:Team {id:$d.teamId}) SET t.name=$d.teamName MERGE (t)-[:USES]->(w)`,
      ),
      s("MATCH (t:Team) WHERE NOT (t)-[:USES]->() DELETE t"),
    ];
  }
  if (e.kind.startsWith("material")) {
    if (d.deleted) return [s("MATCH (m:Material {id:$d.id}) DETACH DELETE m")];
    return [
      s(
        `MERGE (m:Material {id:$d.id}) SET m.code=$d.code,m.name=$d.name,m.unit=$d.unit,m.isKit=$d.isKit,m.active=$d.active WITH m OPTIONAL MATCH (m)-[r:CONTAINS|CAN_BE_REPLACED_BY]->() DELETE r`,
      ),
      s(
        `MATCH (m:Material {id:$d.id}) UNWIND $d.components AS c OPTIONAL MATCH (v:ProjectionVersion {key:'material:'+toString(c.id)}) WITH m,c,v WHERE coalesce(v.deleted,false)=false MERGE (child:Material {id:c.id}) MERGE (m)-[r:CONTAINS]->(child) SET r.qty=c.qty`,
      ),
      s(
        `MATCH (m:Material {id:$d.id}) UNWIND $d.substitutes AS sub OPTIONAL MATCH (v:ProjectionVersion {key:'material:'+toString(sub.id)}) WITH m,sub,v WHERE coalesce(v.deleted,false)=false MERGE (other:Material {id:sub.id}) MERGE (m)-[:CAN_BE_REPLACED_BY]->(other)`,
      ),
    ];
  }
  if (
    d.deleted ||
    !["OPEN", "ASSIGNED", "IN_PROGRESS"].includes(String(d.status))
  )
    return [s("MATCH (o:WorkOrder {id:$d.id}) DETACH DELETE o")];
  return [
    s(
      "MERGE (o:WorkOrder {id:$d.id}) SET o.code=$d.code WITH o OPTIONAL MATCH (o)-[r:NEEDS]->() DELETE r",
    ),
    s(
      "MATCH (o:WorkOrder {id:$d.id}) UNWIND $d.materials AS item MERGE (m:Material {id:item.id}) MERGE (o)-[r:NEEDS]->(m) SET r.qty=item.qty",
    ),
  ];
}
@Injectable()
export class Projection {
  private tail: Promise<unknown> = Promise.resolve();
  private readonly latest = new Map<string, InventoryEvent>();
  constructor(private readonly neo: Neo4j) {}
  exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.tail.then(fn, fn);
    this.tail = next.catch(() => {});
    return next;
  }
  private async applyInTransaction(
    e: InventoryEvent,
    run: (s: Statement[]) => Promise<import("./neo4j.js").NeoResult[]>,
  ) {
    const [r] = await run([
      {
        statement: `MERGE (v:ProjectionVersion {key:$key}) ON CREATE SET v.version=0 SET v.lock=0 WITH v WHERE v.version<$version SET v.version=$version,v.deleted=$deleted RETURN v.version`,
        parameters: {
          key: e.key,
          version: e.version,
          deleted: e.data.deleted === true,
        },
      },
    ]);
    if (r.data.length)
      await run(project({ ...e, data: { ...e.data, version: e.version } }));
  }
  async apply(e: InventoryEvent) {
    if (!validEvent(e)) throw new Error("Geçersiz envanter olayı");
    return this.exclusive(async () => {
      await this.neo.transaction((run) => this.applyInTransaction(e, run));
      if ((this.latest.get(e.key)?.version ?? 0) < e.version)
        this.latest.set(e.key, e);
    });
  }
  async rebuild(events: InventoryEvent[]) {
    if (!Array.isArray(events) || !events.every(validEvent))
      throw new Error("Geçersiz envanter dökümü");
    return this.exclusive(async () => {
      const merged = new Map(events.map((e) => [e.key, e]));
      for (const [key, e] of this.latest)
        if ((merged.get(key)?.version ?? 0) < e.version) merged.set(key, e);
      const ordered = [...merged.values()].sort((a, b) => {
        const rank = (e: InventoryEvent) =>
          e.kind.startsWith("warehouse")
            ? 0
            : e.kind.startsWith("material")
              ? 1
              : e.kind === "stockChanged"
                ? 3
                : 2;
        return rank(a) - rank(b);
      });
      await this.neo.constraints();
      return this.neo.transaction(async (run) => {
        await run([{ statement: "MATCH (n) DETACH DELETE n" }]);
        for (const e of ordered) await this.applyInTransaction(e, run);
        return { events: ordered.length };
      });
    });
  }
}
