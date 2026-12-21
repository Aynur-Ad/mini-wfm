import { Injectable } from "@nestjs/common";
import { RpcException } from "@nestjs/microservices";
import { Neo4j } from "./neo4j.js";
export const BOM = `MATCH p=(root:Material {id:$id})-[:CONTAINS*0..]->(leaf:Material) WHERE NOT (leaf)-[:CONTAINS]->() AND leaf.isKit=false WITH leaf,sum(reduce(q=$quantity,r IN relationships(p)|q*r.qty)) AS quantity RETURN {materialId:leaf.id,code:leaf.code,name:leaf.name,unit:leaf.unit,quantity:round(quantity,2)} AS item ORDER BY leaf.code`;
export const IMPACT_KITS = `MATCH p=(kit:Material)-[:CONTAINS*1..]->(m:Material {id:$id}) WITH kit,min(length(p)) AS steps RETURN {materialId:kit.id,code:kit.code,name:kit.name,steps:steps} AS item ORDER BY steps,kit.code`;
export const IMPACT_ORDERS = `MATCH (o:WorkOrder)-[need:NEEDS]->(root:Material) MATCH p=(root)-[:CONTAINS*0..]->(m:Material {id:$id}) WITH o,sum(reduce(q=need.qty,r IN relationships(p)|q*r.qty)) AS quantity RETURN {workOrderId:o.id,code:o.code,quantity:quantity} AS item ORDER BY o.code`;
export const SOURCES = `MATCH (o:WorkOrder {id:$id})
MATCH (:Team {id:$teamId})-[:USES]->(vehicle:Warehouse {active:true})
CALL { WITH o MATCH (o)-[need:NEEDS]->(root:Material) MATCH p=(root)-[:CONTAINS*0..]->(leaf:Material) WHERE leaf.isKit=false AND NOT (leaf)-[:CONTAINS]->() RETURN leaf,round(sum(reduce(q=need.qty,r IN relationships(p)|q*r.qty)),2) AS required }
OPTIONAL MATCH (vehicle)-[own:HOLDS]->(leaf) WITH vehicle,leaf,required,coalesce(own.qty,0) AS available WITH vehicle,leaf,required,available,CASE WHEN required>available THEN required-available ELSE 0 END AS missing
CALL { WITH vehicle,leaf,missing MATCH replacement=(leaf)-[:CAN_BE_REPLACED_BY*0..2]->(candidate:Material) MATCH (source:Warehouse)-[held:HOLDS]->(candidate) WHERE missing>0 AND held.qty>=missing AND source<>vehicle AND source.active=true AND candidate.active=true MATCH route=(source)-[:SHIPS_TO*1..4]->(vehicle) WITH source,candidate,held,min(reduce(h=0.0,r IN relationships(route)|h+r.hours)) AS hours,min(length(replacement)) AS substituteSteps WITH source,candidate,held,hours,substituteSteps ORDER BY hours,CASE WHEN substituteSteps=0 THEN 0 ELSE 1 END,source.code,candidate.code RETURN collect({warehouseId:source.id,warehouseCode:source.code,materialId:candidate.id,materialCode:candidate.code,quantity:held.qty,hours:hours,isSubstitute:substituteSteps>0,substituteSteps:substituteSteps}) AS sources }
RETURN {materialId:leaf.id,code:leaf.code,unit:leaf.unit,required:required,available:available,missing:missing,sources:sources} AS item ORDER BY leaf.code`;
function fail(statusCode: number, message: string): never {
  throw new RpcException({ statusCode, message });
}
@Injectable()
export class GraphQueries {
  constructor(private readonly neo: Neo4j) {}
  private id(id: number) {
    if (!Number.isSafeInteger(id) || id < 1) fail(400, "Geçersiz kimlik");
  }
  private async execute<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof RpcException) throw e;
      fail(503, "Malzeme ağına şu anda erişilemiyor");
    }
  }
  async bom(id: number, quantity = 1) {
    this.id(id);
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1000000)
      fail(400, "Geçersiz miktar");
    return this.execute(async () => {
      const [root, result] = await this.neo.run([
        {
          statement: "MATCH (m:Material {id:$id}) RETURN m.unit,m.isKit",
          parameters: { id },
        },
        { statement: BOM, parameters: { id, quantity } },
      ]);
      if (!root.data.length) fail(404, "Malzeme graf kopyasında bulunamadı");
      if (root.data[0].row[0] === "PIECE" && !Number.isInteger(quantity))
        fail(400, "Adet tam sayı olmalı");
      if (root.data[0].row[1] && !result.data.length)
        fail(409, "Kit içeriği boş");
      return { leaves: result.data.map((r) => r.row[0]) };
    });
  }
  async impact(id: number) {
    this.id(id);
    return this.execute(async () => {
      const [exists, kits, orders] = await this.neo.run([
        {
          statement: "MATCH (m:Material {id:$id}) RETURN m.id",
          parameters: { id },
        },
        { statement: IMPACT_KITS, parameters: { id } },
        { statement: IMPACT_ORDERS, parameters: { id } },
      ]);
      if (!exists.data.length) fail(404, "Malzeme graf kopyasında bulunamadı");
      const workOrders = orders.data.map(
        (r) => r.row[0] as { quantity: number },
      );
      return {
        kits: kits.data.map((r) => r.row[0]),
        workOrders,
        totalQuantity: workOrders.reduce((n, r) => n + r.quantity, 0),
      };
    });
  }
  async sources(id: number, teamId: number | null) {
    this.id(id);
    if (!teamId) fail(409, "İş emrinin ekibi yok");
    this.id(teamId);
    return this.execute(async () => {
      const [vehicle, order, result] = await this.neo.run([
        {
          statement:
            "MATCH (:Team {id:$teamId})-[:USES]->(w:Warehouse) WHERE w.active=true RETURN w.id",
          parameters: { teamId },
        },
        {
          statement: "MATCH (o:WorkOrder {id:$id}) RETURN o.id",
          parameters: { id },
        },
        { statement: SOURCES, parameters: { id, teamId } },
      ]);
      if (!vehicle.data.length) fail(409, "Ekibin aktif araç deposu yok");
      if (!order.data.length) fail(409, "İş emri graf kopyasında açık değil");
      return { needs: result.data.map((r) => r.row[0]) };
    });
  }
}
