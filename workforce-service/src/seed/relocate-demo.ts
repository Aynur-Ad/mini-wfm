import type { DataSource } from 'typeorm';
import {
  DEMO_BATCH_SIZE,
  DEMO_RADIUS_M,
  ISTANBUL_CENTERS,
  randomLocation,
} from './demo-data.js';

// Aynı demo kodu ve özgün adresi taşıyan kayıtlar. İkinci çalıştırmada
// yeni dağılım alanındaki noktalar ve sürümleri değişmez.
export async function relocateDemo(db: DataSource) {
  const centers = ISTANBUL_CENTERS.map((c) => ({
    ...c,
    address: c.name + ', İstanbul (demo konum)',
  }));
  return db.transaction(async (manager) => {
    await manager.query('SELECT pg_advisory_xact_lock(47, 2026)');
    let last = 0,
      count = 0;
    for (;;) {
      const rows = await manager.query<
        { id: number; lat: number; lng: number }[]
      >(
        `
        SELECT w.id, c.lat, c.lng FROM workforce.work_order w
        JOIN jsonb_to_recordset($1::jsonb) AS c(address text,lat float8,lng float8)
          ON w.address=c.address
        WHERE w.id>$2 AND w.code ~ '^D47-[0-9]{4}-[0-9]{5,}$'
          AND w.title LIKE '[DEMO MWFM-47] %'
          AND w.location IS NOT NULL
          AND NOT ST_DWithin(w.location,ST_SetSRID(ST_MakePoint(c.lng,c.lat),4326)::geography,$3)
        ORDER BY w.id LIMIT $4 FOR UPDATE OF w`,
        [JSON.stringify(centers), last, DEMO_RADIUS_M + 5, DEMO_BATCH_SIZE],
      );
      if (!rows.length) return count;
      const points = rows.map((row) => ({
        id: row.id,
        ...randomLocation(row),
      }));
      await manager.query(
        `UPDATE workforce.work_order w
        SET location=ST_SetSRID(ST_MakePoint(p.lng,p.lat),4326)::geography,
            updated_at=now(),version=w.version+1
        FROM jsonb_to_recordset($1::jsonb) AS p(id int,lat float8,lng float8)
        WHERE w.id=p.id`,
        [JSON.stringify(points)],
      );
      count += rows.length;
      last = rows[rows.length - 1].id;
    }
  });
}
