import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { DataSource } from 'typeorm';
import { FailureAnalysisService } from '../reports/failure-analysis.service.js';
let container: Awaited<ReturnType<PostgreSqlContainer['start']>> | undefined;
let source: DataSource | undefined;
beforeAll(async () => {
  container = await new PostgreSqlContainer('postgres:16-alpine')
    .withDatabase('failure_analysis_test')
    .withUsername('test')
    .withPassword(randomUUID())
    .start();
  source = new DataSource({
    type: 'postgres',
    host: container.getHost(),
    port: container.getPort(),
    database: container.getDatabase(),
    username: container.getUsername(),
    password: container.getPassword(),
  });
  await source.initialize();
  // Historical dirty values are fixtures in this disposable database only.
  await source.query(`CREATE SCHEMA workforce;
    CREATE TABLE workforce.work_order(id serial PRIMARY KEY,fault_code_version text,reason_code text,cause_code text,root_cause_code text,resolution_code text,status text DEFAULT 'OPEN',created_at timestamptz DEFAULT now(),team_id int);
    CREATE TABLE workforce.work_order_status_history(work_order_id int,to_status text,changed_at timestamptz);`);
});
afterEach(async () => {
  if (source?.isInitialized)
    await source.query(
      'TRUNCATE workforce.work_order_status_history, workforce.work_order RESTART IDENTITY',
    );
});
afterAll(async () => {
  try {
    if (source?.isInitialized) await source.destroy();
  } finally {
    await container?.stop();
  }
});
it('1602 null ve 16 eski katalog boş kaydı tek Belirtilmedi grubudur; toplam 2022 korunur', async () => {
  await source!
    .query(`INSERT INTO workforce.work_order(fault_code_version) SELECT 'edas-v2' FROM generate_series(1,1602);
    INSERT INTO workforce.work_order(fault_code_version,reason_code,cause_code,root_cause_code,resolution_code) SELECT 'legacy-v1','',E' \\t',E'\\n ',E' \\r ' FROM generate_series(1,16);
    INSERT INTO workforce.work_order(fault_code_version,reason_code,cause_code,root_cause_code,resolution_code) SELECT 'edas-v2','ARZ-01','SBP-01','KNK-02','CZM-01' FROM generate_series(1,404);`);
  const rows = await new FailureAnalysisService(source!).analyze();
  expect(rows).toHaveLength(2);
  expect(rows.find((row) => row.rootCauseCode === null)).toMatchObject({
    faultCodeVersion: '',
    reasonCode: null,
    causeCode: null,
    resolutionCode: null,
    count: 1618,
  });
  expect(rows.reduce((sum, row) => sum + row.count, 0)).toBe(2022);
});
it('gerçek kodlar sürümleriyle korunur; boşluklu neden kodu filtrelenebilir', async () => {
  await source!.query(
    `INSERT INTO workforce.work_order(fault_code_version,reason_code,root_cause_code) VALUES ('edas-v2',' ARZ-01 ',' KNK-02 '),('legacy-v1',E'\\tARZ-01','KNK-02');`,
  );
  const rows = await new FailureAnalysisService(source!).analyze({
    reasonCode: 'ARZ-01',
  });
  expect(rows).toHaveLength(2);
  expect(rows.map((row) => row.faultCodeVersion).sort()).toEqual([
    'edas-v2',
    'legacy-v1',
  ]);
  expect(
    rows.every(
      (row) =>
        row.reasonCode === 'ARZ-01' &&
        row.rootCauseCode === 'KNK-02' &&
        row.count === 1,
    ),
  ).toBe(true);
});
it('birleşen boş grupta tamamlanan adet ve süre hesabı korunur', async () => {
  await source!
    .query(`INSERT INTO workforce.work_order(fault_code_version,status) VALUES ('edas-v2','COMPLETED'),('legacy-v1','COMPLETED');
    INSERT INTO workforce.work_order_status_history VALUES (1,'IN_PROGRESS','2026-12-01T09:00:00Z'),(1,'COMPLETED','2026-12-01T09:30:00Z'),(2,'IN_PROGRESS','2026-12-01T09:00:00Z'),(2,'COMPLETED','2026-12-01T10:30:00Z');`);
  expect(await new FailureAnalysisService(source!).analyze()).toEqual([
    {
      faultCodeVersion: '',
      reasonCode: null,
      causeCode: null,
      rootCauseCode: null,
      resolutionCode: null,
      count: 2,
      completedCount: 2,
      timedCount: 2,
      averageMinutes: 60,
    },
  ]);
});
