import { DataSource } from 'typeorm';
import { DefinitionsService } from './definitions.service.js';
import { InventoryEventsPublisher } from './inventory-events.publisher.js';
import { GraphExportService } from './graph-export.service.js';
import { ConfigService } from '@nestjs/config';
export async function seedInventory(db: DataSource, publish = false) {
  const events = publish
    ? new InventoryEventsPublisher(
        new GraphExportService(db),
        new ConfigService(process.env),
      )
    : new InventoryEventsPublisher();
  const d = new DefinitionsService(db, events);
  try {
    const [team] = await db.query(
      `INSERT INTO workforce.team(name) VALUES('Saha Ekibi 1') ON CONFLICT(name) DO UPDATE SET name=excluded.name RETURNING id`,
    );
    const ws: Record<string, number> = {},
      ms: Record<string, number> = {};
    for (const [code, name, type, lat, lng] of [
      ['MERKEZ', 'Merkez depo', 'CENTRAL', 41.01, 29.01],
      ['BOLGE-K', 'Kadıköy bölge deposu', 'REGIONAL', 40.99, 29.03],
      ['BOLGE-B', 'Beşiktaş bölge deposu', 'REGIONAL', 41.04, 29.0],
      ['ARAC-1', 'Saha Ekibi 1 aracı', 'VEHICLE', null, null],
    ] as const) {
      const [old] = await db.query(
        'SELECT id FROM workforce.warehouse WHERE code=$1',
        [code],
      );
      ws[code] =
        old?.id ??
        (
          await d.warehouse({
            code,
            name,
            type,
            ...(type === 'VEHICLE'
              ? { teamId: team.id }
              : { location: { lat: lat!, lng: lng! } }),
          })
        ).id;
    }
    for (const [code, name, unit, isKit] of [
      ['KNK-01', 'Konnektör', 'PIECE', false],
      ['EK-01', 'Ek kutusu', 'PIECE', false],
      ['EK-02', 'Ek kutusu, eski model', 'PIECE', false],
      ['FBR-01', 'Fiber kablo', 'METER', false],
      ['KIT-KNK', 'Konnektör seti', 'PIECE', true],
      ['KIT-FBR', 'Fiber bağlantı kiti', 'PIECE', true],
    ] as const) {
      const [old] = await db.query(
        'SELECT id FROM workforce.material WHERE code=$1',
        [code],
      );
      ms[code] =
        old?.id ?? (await d.saveMaterial({ code, name, unit, isKit })).id;
    }
    for (const [from, links] of [
      [
        'MERKEZ',
        [
          ['BOLGE-K', 4],
          ['BOLGE-B', 4],
          ['ARAC-1', 6],
        ],
      ],
      ['BOLGE-B', [['BOLGE-K', 2]]],
      ['BOLGE-K', [['ARAC-1', 1]]],
    ] as [string, [string, number][]][]) {
      const existing = (await d.findWarehouse(ws[from])).links;
      if (!existing.length)
        await d.links(
          ws[from],
          links.map(([to, transferHours]) => ({
            toWarehouseId: ws[to],
            transferHours,
          })),
        );
    }
    for (const [kit, items] of [
      [
        'KIT-KNK',
        [
          ['KNK-01', 4],
          ['EK-01', 1],
        ],
      ],
      [
        'KIT-FBR',
        [
          ['KIT-KNK', 2],
          ['FBR-01', 50],
        ],
      ],
    ] as [string, [string, number][]][]) {
      if (!(await d.findMaterial(ms[kit])).components.length)
        await d.components(
          ms[kit],
          items.map(([code, quantity]) => ({
            componentId: ms[code],
            quantity,
          })),
        );
    }
    if (!(await d.findMaterial(ms['EK-01'])).substitutes.length)
      await d.substitutes(ms['EK-01'], [ms['EK-02']]);
    return { warehouses: ws, materials: ms, teamId: team.id as number };
  } finally {
    events.onModuleDestroy();
  }
}
