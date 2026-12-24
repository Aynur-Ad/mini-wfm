// Run from the repository root. No names, passwords or individual records are printed.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const sql = `
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '20s';
SELECT current_database() AS veritabani, current_setting('transaction_read_only') AS salt_okunur;
WITH aday AS (
  SELECT w.id FROM workforce.work_order w
  WHERE w.code ~ '^D47-[0-9]{4}-[0-9]{5,}$'
    AND EXISTS (
      SELECT 1 FROM workforce.work_order_status_history h
      WHERE h.work_order_id=w.id AND h.from_status IS NULL
        AND h.reason='MWFM-47 demo başlangıç durumu'
        AND h.changed_by_id=w.created_by_id
    )
)
SELECT 'Tüm iş emirleri' AS kapsam, count(*) AS adet FROM workforce.work_order
UNION ALL SELECT 'D47 önekli işler', count(*) FROM workforce.work_order WHERE code LIKE 'D47-%'
UNION ALL SELECT 'Demo kodu ve başlangıç geçmişi eşleşen işler', count(*) FROM aday
UNION ALL SELECT 'Bu işlere bağlı ek dosyalar', count(*) FROM workforce.work_order_attachment WHERE work_order_id IN (SELECT id FROM aday)
UNION ALL SELECT 'Bu işlere bağlı stok hareketleri', count(*) FROM workforce.stock_movement WHERE work_order_id IN (SELECT id FROM aday)
UNION ALL SELECT 'Bu işlere bağlı yorumlar', count(*) FROM workforce.work_order_comment WHERE work_order_id IN (SELECT id FROM aday)
UNION ALL SELECT 'Bu işlere bağlı malzeme satırları', count(*) FROM workforce.work_order_material WHERE work_order_id IN (SELECT id FROM aday)
UNION ALL SELECT 'Tüm personel', count(*) FROM workforce.workforce_user
UNION ALL SELECT 'Demo sicil biçimli personel', count(*) FROM workforce.workforce_user WHERE registration_number ~ '^DEMO-P-[0-9]{5}$'
UNION ALL SELECT 'Tüm ekipler', count(*) FROM workforce.team
UNION ALL SELECT 'Tüm vardiyalar', count(*) FROM workforce.shift
UNION ALL SELECT 'Demo sicili ve notuyla eşleşen vardiyalar', count(*)
  FROM workforce.shift s JOIN workforce.workforce_user u ON u.id=s.workforce_user_id
  WHERE u.registration_number ~ '^DEMO-P-[0-9]{5}$' AND s.note='[DEMO-PERSONEL-VARDIYA] Örnek çalışma planı';

SELECT (SELECT revision FROM workforce.catalog_metadata WHERE id=1) AS katalog_surumu,
       (SELECT count(*) FROM workforce.reason_code) AS neden,
       (SELECT count(*) FROM workforce.cause_code) AS sebep,
       (SELECT count(*) FROM workforce.root_cause_code) AS kok_neden,
       (SELECT count(*) FROM workforce.solution_code) AS cozum,
       (SELECT count(*) FROM workforce.catalog_filter) AS zincir;
ROLLBACK;
`;

try {
  const output = execFileSync(
    "docker",
    [
      "compose", "-f", "docker-compose.yaml", "exec", "-T", "postgres",
      "psql", "-X", "-v", "ON_ERROR_STOP=1", "-P", "pager=off",
      "-U", "postgres", "-d", "mini_wfm",
    ],
    {
      cwd: fileURLToPath(new URL("../", import.meta.url)),
      input: sql,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "inherit"],
    },
  );
  console.log(output);
  console.log("Eşleşmeler inceleme amaçlıdır. Hiçbir kayıt değiştirilmedi.");
} catch {
  console.error("Rapor alınamadı. Docker ve mevcut PostgreSQL servisini kontrol edin.");
  process.exitCode = 1;
}
