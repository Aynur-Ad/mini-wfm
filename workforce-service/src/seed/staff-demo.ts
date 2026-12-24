import 'reflect-metadata';
import { assertDemoTarget, checkedDemoArgs } from './demo-safety.js';
import { DataSource } from 'typeorm';
import { parseStaffDemoArgs } from './staff-demo-data.js';
import { seedStaffDemo } from './staff-demo-seeder.js';
import { validateEnvironment } from '../config/environment.js';

let db: DataSource | undefined;
try {
  const options = parseStaffDemoArgs(checkedDemoArgs(process.argv.slice(2)));
  const { dbConfig } = await import('../data-source.js');
  assertDemoTarget(process.env);
  const env = validateEnvironment(process.env);
  db = new DataSource({ ...dbConfig, migrationsRun: false, logging: false });
  await db.initialize();
  const result = await seedStaffDemo(db, options, {
    timezoneOffsetMinutes: env.TIMEZONE_OFFSET_MINUTES,
    minRestHours: env.MIN_REST_HOURS,
    maxWeeklyHours: env.MAX_WEEKLY_HOURS,
    maxConsecutiveDays: env.MAX_CONSECUTIVE_DAYS,
  });
  console.log(
    `Personel demosu: ${result.createdPeople} yeni, ${result.reusedPeople} mevcut personel kullanıldı; ${result.inactivePeople} pasif personel atlandı.`,
  );
  console.log(
    `Vardiya demosu: ${result.insertedShifts} eklendi, ${result.deletedShifts} demo vardiyası silindi. Çakışma: ${result.skippedOverlap}, çalışma kuralı: ${result.skippedRules} vardiya atlandı.`,
  );
  console.log(
    `Takvim aralığı: ${result.fromDate} – ${result.toDate}. Süre: ${result.elapsedMs} ms.`,
  );
} catch (error) {
  console.error(
    'Personel/vardiya demosu üretilemedi:',
    error instanceof Error ? error.message : String(error),
  );
  process.exitCode = 1;
} finally {
  if (db?.isInitialized) await db.destroy();
}
