// Read-only status output; does not depend on the application's masked schema logger.
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const { default: db } = await import(
  pathToFileURL(path.join(root, 'src/data-source.ts')).href
);
db.setOptions({
  migrationsRun: false,
  synchronize: false,
  dropSchema: false,
  logging: false,
});
try {
  await db.initialize();
  const rows = await db.query('SELECT name FROM public.migrations');
  const applied = new Set(rows.map((row) => row.name));
  console.table(
    db.migrations.map((migration) => {
      const name = migration.name ?? migration.constructor.name;
      return {
        Durum: applied.has(name) ? 'Uygulandı' : 'BEKLİYOR',
        Migration: name,
      };
    }),
  );
} finally {
  if (db.isInitialized) await db.destroy();
}
