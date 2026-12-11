// Retires known, unmodified files only. Never executes a migration.
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs/promises';
const scripts = path.dirname(fileURLToPath(import.meta.url));
const serviceRoot = path.resolve(scripts, '..'),
  projectRoot = path.resolve(serviceRoot, '..');
const manifest = JSON.parse(
  await fs.readFile(path.join(scripts, 'obsolete-catalog-files.json'), 'utf8'),
);
process.chdir(serviceRoot);
const { default: db } = await import(
  pathToFileURL(path.join(serviceRoot, 'src/data-source.ts')).href
);
db.setOptions({
  migrationsRun: false,
  synchronize: false,
  dropSchema: false,
  logging: false,
});
try {
  await db.initialize();
  const applied = await db.query('SELECT name FROM public.migrations');
  if (applied.some((row) => manifest.retiredMigrations.includes(row.name)))
    throw new Error(
      'Kaldırılması planlanan migration veritabanında uygulanmış görünüyor. Dosyalar silinmedi. İleri düzeltme migrationı için önce durumu inceleyin.',
    );
} finally {
  if (db.isInitialized) await db.destroy();
}
const verified = [];
for (const item of manifest.files) {
  const full = path.resolve(projectRoot, item.path);
  if (!full.startsWith(projectRoot + path.sep))
    throw new Error('Geçersiz dosya yolu');
  let bytes;
  try {
    bytes = await fs.readFile(full);
  } catch (error) {
    if (error.code === 'ENOENT') continue;
    throw error;
  }
  const text = bytes
    .toString('utf8')
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n');
  const hash = createHash('sha256').update(text, 'utf8').digest('hex');
  if (hash !== item.sha256)
    throw new Error(
      `Dosya önceki teslimden farklı; hiçbir dosya kaldırılmadı: ${item.path}`,
    );
  verified.push({ ...item, full });
}
if (!verified.length)
  console.log(
    'Eski dosyalar zaten kaldırılmış. Veritabanına değişiklik yapılmadı.',
  );
else {
  const backup = await fs.mkdtemp(
    path.join(os.tmpdir(), 'ekipera-catalog-backup-'),
  );
  // Back up every file before removing any file.
  for (const item of verified) {
    const target = path.join(backup, item.path);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.copyFile(item.full, target);
  }
  for (const item of verified) {
    await fs.unlink(item.full);
    console.log(`Kaldırıldı: ${item.path}`);
  }
  console.log(`Yedek: ${backup}`);
  console.log('Migration çalıştırılmadı.');
}
