import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { parseDemoArgs } from './demo-data.js';
import { seedDemo } from './demo-seeder.js';
import { seedInventory } from '../inventory/seed-inventory.js';

let dataSource: DataSource | undefined;
try {
  const options = parseDemoArgs(process.argv.slice(2));
  const { dbConfig } = await import('../data-source.js');
  // Mevcut migration geçmişine dokunmaz; eksik MWFM-46 migration'ı SQL hatası verir.
  dataSource = new DataSource({
    ...dbConfig,
    migrationsRun: false,
    logging: false,
  });
  await dataSource.initialize();
  await seedInventory(dataSource, true);
  const result = await seedDemo(dataSource, options);
  console.log(
    `MWFM-47: ${result.inserted} iş emri eklendi, ${result.deleted} demo iş emri silindi. ${result.batches} grup, ${result.elapsedMs} ms.`,
  );
} catch (error) {
  console.error(
    'Demo verisi üretilemedi:',
    error instanceof Error ? error.message : String(error),
  );
  process.exitCode = 1;
} finally {
  if (dataSource?.isInitialized) await dataSource.destroy();
}
