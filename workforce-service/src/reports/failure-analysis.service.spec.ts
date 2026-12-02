import { describe, it, expect, vi } from 'vitest';
import type { DataSource } from 'typeorm';
import { FailureAnalysisService } from './failure-analysis.service.js';
describe('Arıza analizi servisi', () => {
  it('tarih, ekip ve neden filtrelerini parametre olarak geçirir; gerçek durum geçmişini kullanır', async () => {
    const query = vi.fn().mockResolvedValue([]),
      service = new FailureAnalysisService({ query } as unknown as DataSource);
    await service.analyze({
      from: '2026-10-01T00:00:00Z',
      to: '2027-01-01T00:00:00Z',
      teamId: 2,
      reasonCode: 'ARZ-01',
    });
    const [sql, parameters] = query.mock.calls[0];
    expect(parameters).toEqual([
      new Date('2026-10-01T00:00:00Z'),
      new Date('2027-01-01T00:00:00Z'),
      2,
      'ARZ-01',
    ]);
    expect(sql).toContain(
      "MIN(h.changed_at) FILTER (WHERE h.to_status = 'IN_PROGRESS')",
    );
    expect(sql).toContain(
      "MAX(h.changed_at) FILTER (WHERE h.to_status = 'COMPLETED')",
    );
    expect(sql).toContain(
      "f.status = 'COMPLETED' AND timing.completed >= timing.started",
    );
    expect(sql).toContain('created_at >= $1');
    expect(sql).not.toContain('updated_at');
  });
  it.each([
    { from: '2026-01-01' },
    { from: 'invalid', to: '2026-12-02' },
    { from: '2026-12-02', to: '2026-01-01' },
    { from: '2024-01-01', to: '2026-12-02' },
    { teamId: 0 },
    { reasonCode: "ARZ-01';DROP TABLE x" },
  ])('geçersiz filtreyi SQL öncesi reddeder: %o', async (filter) => {
    const query = vi.fn(),
      service = new FailureAnalysisService({ query } as unknown as DataSource);
    await expect(service.analyze(filter)).rejects.toMatchObject({
      error: { statusCode: 400 },
    });
    expect(query).not.toHaveBeenCalled();
  });
  it('dashboard için tarih filtresiz tüm verileri toplar', async () => {
    const query = vi.fn().mockResolvedValue([]),
      service = new FailureAnalysisService({ query } as unknown as DataSource);
    expect(await service.analyze()).toEqual([]);
    expect(query.mock.calls[0][1]).toEqual([null, null, null, null]);
  });
});
