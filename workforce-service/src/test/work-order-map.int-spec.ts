import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { startPostgresTestDatabase } from './postgres-test.helper.js';
import type { PostgresTestDatabase } from './postgres-test.helper.js';
import { WorkOrderMapService } from '../work-orders/work-order-map.service.js';
import { WorkOrder } from '../work-orders/entities/work-order.entity.js';
import { Team } from '../teams/entities/team.entity.js';
import {
  WorkOrderPriority,
  WorkOrderStatus,
} from '../work-orders/work-order.enums.js';

interface TestOrder {
  title: string;
  lat?: number;
  lng?: number;
  status?: WorkOrderStatus;
  priority?: WorkOrderPriority;
  teamId?: number;
  dueAt?: string;
}

describe('MWFM-48 — gerçek PostGIS harita sorguları', () => {
  let db: PostgresTestDatabase | undefined;
  let service: WorkOrderMapService;
  let actorId: number;
  let teamId: number;
  const bbox = '29.00,40.97,29.06,41.02';
  beforeAll(async () => {
    db = await startPostgresTestDatabase();
    service = new WorkOrderMapService(db.dataSource.getRepository(WorkOrder));
  });
  beforeEach(async () => {
    const [actor] = await db!.dataSource.query<{ id: number }[]>(
      'SELECT id FROM workforce.account ORDER BY id LIMIT 1',
    );
    actorId = actor.id;
    const result = await db!.dataSource
      .getRepository(Team)
      .insert({ name: 'Harita test ekibi' });
    teamId = result.identifiers[0].id as number;
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await db?.clean();
  });
  afterAll(async () => {
    await db?.stop();
  });

  async function insert(orders: TestOrder[]) {
    // Sorguların veri şekliyle ilgisi olmayan iş emri servis kurallarına bağlı olmadan fixture hazırla.
    return db!.dataSource.query<{ id: number; title: string }[]>(
      `WITH data AS (
        SELECT nextval(pg_get_serial_sequence('workforce.work_order','id'))::int AS id, x.*
        FROM jsonb_to_recordset($1::jsonb) AS x(title text,lat float8,lng float8,status text,priority text,"teamId" int,"dueAt" timestamptz)
      ) INSERT INTO workforce.work_order (id,code,title,status,priority,team_id,due_at,created_by_id,location)
      SELECT id,'T48-' || id::text,title,COALESCE(status,'OPEN')::workforce.work_order_status_enum,
        COALESCE(priority,'MEDIUM')::workforce.work_order_priority_enum,"teamId",COALESCE("dueAt",'2099-01-01'::timestamptz),$2,
        CASE WHEN lat IS NULL OR lng IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint(lng,lat),4326)::geography END
      FROM data RETURNING id,title`,
      [JSON.stringify(orders), actorId],
    );
  }

  it('Kadıköy bbox sınırları dahil yalnız içerideki konumları ve gerekli alanları döndürür', async () => {
    await insert([
      { title: 'merkez', lat: 40.99, lng: 29.03 },
      { title: 'güneybatı', lat: 40.97, lng: 29 },
      { title: 'güneydoğu', lat: 40.97, lng: 29.06 },
      { title: 'kuzeybatı', lat: 41.02, lng: 29 },
      { title: 'kuzeydoğu', lat: 41.02, lng: 29.06 },
      { title: 'alt kenar ortası', lat: 40.97, lng: 29.03 },
      { title: 'dışarı doğu', lat: 40.99, lng: 29.060001 },
      { title: 'dışarı güney', lat: 40.969999, lng: 29.03 },
      { title: 'konumsuz' },
    ]);
    const result = await service.map({ bbox });
    expect(result.truncated).toBe(false);
    expect(result.items.map((item) => item.title)).toEqual([
      'merkez',
      'güneybatı',
      'güneydoğu',
      'kuzeybatı',
      'kuzeydoğu',
      'alt kenar ortası',
    ]);
    expect(result.items[0].location).toEqual({ lat: 40.99, lng: 29.03 });
    expect(result.items[0]).not.toHaveProperty('createdById');
    expect(result.items[0]).not.toHaveProperty('description');
    expect(await service.map({ bbox: '30,41,30.01,41.01' })).toEqual({
      items: [],
      truncated: false,
    });
  });

  it('status OR, diğer filtreler AND; overdue yalnız kapanmamış ve geçmiş işleri getirir', async () => {
    const common = {
      lat: 40.99,
      lng: 29.03,
      priority: WorkOrderPriority.HIGH,
      teamId,
      dueAt: '2000-01-01',
    };
    await insert([
      { ...common, title: 'hedef', status: WorkOrderStatus.ASSIGNED },
      { ...common, title: 'açık', status: WorkOrderStatus.OPEN },
      {
        ...common,
        title: 'gelecek',
        status: WorkOrderStatus.ASSIGNED,
        dueAt: '2099-01-01',
      },
      { ...common, title: 'kapalı', status: WorkOrderStatus.CANCELLED },
      {
        ...common,
        title: 'düşük',
        status: WorkOrderStatus.ASSIGNED,
        priority: WorkOrderPriority.LOW,
      },
      {
        ...common,
        title: 'ekipsiz',
        status: WorkOrderStatus.OPEN,
        teamId: undefined,
      },
    ]);
    const filters = {
      bbox,
      status: [WorkOrderStatus.OPEN, WorkOrderStatus.ASSIGNED],
      priority: WorkOrderPriority.HIGH,
      teamId,
    };
    const result = await service.map({ ...filters, overdue: true });
    expect(result.items.map((item) => item.title)).toEqual(['hedef', 'açık']);
    expect(result.items.every((item) => item.isOverdue)).toBe(true);
    expect(
      (await service.map({ ...filters, overdue: false })).items.map(
        (item) => item.title,
      ),
    ).toEqual(['hedef', 'açık', 'gelecek']);
    expect(
      (await service.map({ bbox, overdue: true })).items.some(
        (item) => item.title === 'kapalı',
      ),
    ).toBe(false);
  });

  it('iptaller varsayılan listede, açıkça istenince ve 2000 kayıt sınırında görünmez', async () => {
    await insert([
      { title: 'açık', lat: 40.99, lng: 29.03, status: WorkOrderStatus.OPEN },
      {
        title: 'tamamlandı',
        lat: 40.99,
        lng: 29.03,
        status: WorkOrderStatus.COMPLETED,
      },
      ...Array.from({ length: 2001 }, (_, i) => ({
        title: `iptal ${i}`,
        lat: 40.99,
        lng: 29.03,
        status: WorkOrderStatus.CANCELLED,
      })),
    ]);
    const result = await service.map({ bbox });
    expect(result.items.map((item) => item.title)).toEqual([
      'açık',
      'tamamlandı',
    ]);
    expect(result.truncated).toBe(false);
    expect(
      await service.map({ bbox, status: [WorkOrderStatus.CANCELLED] }),
    ).toEqual({ items: [], truncated: false });
    expect(
      (
        await service.map({
          bbox,
          status: [WorkOrderStatus.CANCELLED, WorkOrderStatus.OPEN],
        })
      ).items.map((item) => item.title),
    ).toEqual(['açık']);
  });
  it('2001 eşleşmede truncated=true, tam 2000 eşleşmede false döner', async () => {
    await insert(
      Array.from({ length: 2001 }, (_, i) => ({
        title: `iş ${i}`,
        lat: 40.99,
        lng: 29.03,
      })),
    );
    const truncated = await service.map({ bbox });
    expect(truncated.items).toHaveLength(2000);
    expect(truncated.truncated).toBe(true);
    const ids = truncated.items.map((item) => item.id);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
    await db!.dataSource.query(
      'DELETE FROM workforce.work_order WHERE id=(SELECT max(id) FROM workforce.work_order)',
    );
    const exact = await service.map({ bbox });
    expect(exact.items).toHaveLength(2000);
    expect(exact.truncated).toBe(false);
  });

  it('Taksim yakınlığı metre cinsinden ve artan sırada; kapanmış/uzak/konumsuz işler hariç', async () => {
    const center = { lat: 41.037, lng: 28.9857 };
    await insert([
      {
        title: 'yakın',
        ...center,
        lng: 28.9867,
        status: WorkOrderStatus.ASSIGNED,
        teamId,
      },
      {
        title: 'orta',
        ...center,
        lng: 28.9957,
        status: WorkOrderStatus.IN_PROGRESS,
        teamId,
      },
      { title: 'sıfır', ...center },
      { title: 'uzak', ...center, lng: 29.0257 },
      { title: 'iptal', ...center, status: WorkOrderStatus.CANCELLED },
      { title: 'tamamlandı', ...center, status: WorkOrderStatus.COMPLETED },
      { title: 'konumsuz' },
    ]);
    const result = await service.nearby({ ...center, radius: 2000 });
    expect(result.items.map((item) => item.title)).toEqual([
      'sıfır',
      'yakın',
      'orta',
    ]);
    expect(result.items[0].distanceM).toBe(0);
    // 41 derece enlemde 0.001 derece boylam yaklaşık 84 metredir.
    expect(result.items[1].distanceM).toBeGreaterThan(80);
    expect(result.items[1].distanceM).toBeLessThan(90);
    expect(result.items[2].distanceM).toBeGreaterThan(800);
    expect(result.items[2].distanceM).toBeLessThan(900);
    expect(
      (await service.nearby(center)).items.some(
        (item) => item.title === 'uzak',
      ),
    ).toBe(true);
    expect(
      (await service.nearby({ ...center, radius: 1 })).items.map(
        (item) => item.title,
      ),
    ).toEqual(['sıfır']);
  });

  it('aynı mesafede ID sırası sabittir ve sonuç 50 kayıtla sınırlıdır', async () => {
    await insert(
      Array.from({ length: 61 }, (_, i) => ({
        title: `yakın ${i}`,
        lat: 41.037,
        lng: 28.9857,
      })),
    );
    const { items } = await service.nearby({
      lat: 41.037,
      lng: 28.9857,
      radius: 1,
    });
    expect(items).toHaveLength(50);
    expect(items.every((item) => item.distanceM === 0)).toBe(true);
    expect(items.map((item) => item.id)).toEqual(
      items.map((item) => item.id).sort((a, b) => a - b),
    );
  });

  it('ters bbox ve 1 dereceden büyük alan SQL öncesi 400 verir', async () => {
    await expect(
      service.map({ bbox: '29.06,40.97,29,41.02' }),
    ).rejects.toMatchObject({ error: { statusCode: 400 } });
    await expect(service.map({ bbox: '28,40,30,41' })).rejects.toMatchObject({
      error: { statusCode: 400, message: 'Haritayı yakınlaştırın' },
    });
  });

  it('gerçek sorguların EXPLAIN planında mevcut geography GIST indeksi kullanılır', async () => {
    await insert(
      Array.from({ length: 5000 }, (_, i) => ({
        title: `uzak ${i}`,
        lat: 40.5 + (i % 100) * 0.005,
        lng: 28.5 + Math.floor(i / 100) * 0.005,
      })),
    );
    await insert([{ title: 'Taksim', lat: 41.037, lng: 28.9857 }]);
    await db!.dataSource.query('ANALYZE workforce.work_order');
    const repository = db!.dataSource.getRepository(WorkOrder);
    for (const mode of ['map', 'nearby'] as const) {
      const builder = repository.createQueryBuilder('wo');
      const spy = vi
        .spyOn(repository, 'createQueryBuilder')
        .mockReturnValueOnce(builder);
      const queryService = new WorkOrderMapService(repository);
      try {
        if (mode === 'map')
          await queryService.map({ bbox: '28.9856,41.0369,28.9858,41.0371' });
        else
          await queryService.nearby({
            lat: 41.037,
            lng: 28.9857,
            radius: 2000,
          });
        const [sql, parameters] = builder.getQueryAndParameters();
        const plan = await db!.dataSource.query(
          `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${sql}`,
          parameters,
        );
        expect(JSON.stringify(plan)).toContain('IDX_work_order_location');
        console.info(`MWFM-48 ${mode} EXPLAIN: ${JSON.stringify(plan)}`);
      } finally {
        spy.mockRestore();
      }
    }
  });
});
