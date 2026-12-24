import type { DataSource } from 'typeorm';
import {
  DEMO_BATCH_SIZE,
  DEMO_CODE_PREFIX,
  makeDemoOrder,
} from './demo-data.js';
import type { DemoFaultChain } from './demo-data.js';

export async function seedDemo(
  dataSource: DataSource,
  options: { count: number; reset: boolean },
) {
  if (
    !Number.isSafeInteger(options.count) ||
    options.count < 1 ||
    options.count > 100000
  ) {
    throw new Error('İş emri sayısı 1–100000 arasında bir tam sayı olmalı.');
  }
  const started = performance.now();
  const result = await dataSource.transaction(async (manager) => {
    // İki demo üretici aynı anda reset/ekleme yapmasın; normal iş emri sequence'i korunur.
    await manager.query('SELECT pg_advisory_xact_lock(47, 2026)');
    const actors = await manager.query<{ id: number }[]>(
      "SELECT id FROM workforce.account WHERE is_active=true AND role IN ('ADMIN','PLANNER') ORDER BY id LIMIT 1",
    );
    if (!actors.length)
      throw new Error('Önce aktif bir ADMIN veya PLANNER hesabı oluştur.');
    const teams = await manager.query<{ id: number }[]>(
      'SELECT id FROM workforce.team WHERE is_active=true ORDER BY id',
    );
    if (!teams.length) throw new Error('Önce en az bir aktif ekip oluştur.');
    const chains = await manager.query<DemoFaultChain[]>(
      `SELECT r.code AS reason, c.code AS cause, k.code AS root, s.code AS resolution
       FROM workforce.catalog_filter f
       JOIN workforce.reason_code r ON r.id=f.reason_id
       JOIN workforce.cause_code c ON c.id=f.cause_id
       JOIN workforce.root_cause_code k ON k.id=f.root_cause_id
       JOIN workforce.solution_code s ON s.id=f.resolution_id
       WHERE f.is_active AND r.is_active AND c.is_active AND k.is_active AND s.is_active
       ORDER BY r.code,c.code,k.code,s.code`,
    );
    if (!chains.length)
      throw new Error(
        'Demo tamamlanmış işler için en az bir aktif tam arıza kodu zinciri gerekli.',
      );
    let deleted = 0;
    if (options.reset) {
      // Sadece üreticinin kodunu ve ilk durum kaydını taşıyan işleri kilitle.
      const targets = await manager.query<{ id: number }[]>(
        `SELECT w.id FROM workforce.work_order w
         WHERE w.code ~ '^D47-[0-9]{4}-[0-9]{5,}$'
           AND EXISTS (
             SELECT 1 FROM workforce.work_order_status_history h
             WHERE h.work_order_id=w.id AND h.from_status IS NULL
               AND h.reason='MWFM-47 demo başlangıç durumu'
               AND h.changed_by_id=w.created_by_id
           )
         ORDER BY w.id FOR UPDATE OF w`,
      );
      const ids = targets.map(({ id }) => id);
      await manager.query(
        'DELETE FROM workforce.work_order_status_history WHERE work_order_id=ANY($1::int[])',
        [ids],
      );
      const rows = await manager.query<{ count: number }[]>(
        `WITH deleted AS (
           DELETE FROM workforce.work_order WHERE id=ANY($1::int[]) RETURNING id
         ) SELECT count(*)::int AS count FROM deleted`,
        [ids],
      );
      deleted = rows[0].count;
    }
    const now = new Date();
    const teamIds = teams.map((team) => team.id);
    let batches = 0;
    for (let start = 0; start < options.count; start += DEMO_BATCH_SIZE) {
      const orders = Array.from(
        { length: Math.min(DEMO_BATCH_SIZE, options.count - start) },
        (_, index) => makeDemoOrder(start + index, teamIds, chains, now),
      );
      // Her 500 kayıt tek INSERT; ID ve kod aynı nextval değerinden türetilir.
      // Seed uygulama servislerini başlatmaz ve RabbitMQ'ya toplu olay göndermez.
      await manager.query(
        `WITH input AS (
           SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(
             title text, priority text, status text, "teamId" int, "dueAt" timestamptz,
             lng double precision, lat double precision, address text,
             reason text, cause text, root text, resolution text)
         ), allocated AS MATERIALIZED (
           SELECT nextval(pg_get_serial_sequence('workforce.work_order','id'))::int AS id, input.* FROM input
         ), inserted AS (
           INSERT INTO workforce.work_order
             (id,code,title,priority,status,team_id,due_at,created_by_id,location,address,
              fault_code_version,reason_code,cause_code,root_cause_code,resolution_code)
           SELECT id,$2::text || $3::text || '-' || lpad(id::text,greatest(5,length(id::text)),'0'),title,
             priority::workforce.work_order_priority_enum,status::workforce.work_order_status_enum,
             "teamId","dueAt",$4,ST_SetSRID(ST_MakePoint(lng,lat),4326)::geography,address,
             'edas-v2',reason,cause,root,resolution FROM allocated
           RETURNING id,status,team_id
         )
         INSERT INTO workforce.work_order_status_history
           (work_order_id,from_status,to_status,team_id,reason,changed_by_id)
         SELECT id,NULL,status::text,team_id,'MWFM-47 demo başlangıç durumu',$4 FROM inserted`,
        [
          JSON.stringify(orders),
          DEMO_CODE_PREFIX,
          now.getUTCFullYear(),
          actors[0].id,
        ],
      );
      batches++;
    }
    return { inserted: options.count, deleted, batches };
  });
  return { ...result, elapsedMs: Math.round(performance.now() - started) };
}
