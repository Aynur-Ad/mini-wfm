// Local Docker installation only. No command restores into the source.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, createReadStream, existsSync, mkdirSync, mkdtempSync, openSync,
  readFileSync, realpathSync, renameSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, isAbsolute, join, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
const base = join(homedir(), "WFM-Backups");
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const imageId = /^sha256:[a-f0-9]{64}$/;
const tables = ["reason_code", "cause_code", "root_cause_code", "solution_code",
  "catalog_filter", "catalog_metadata"];
const counts = ["work_order", "workforce_user", "team", "shift", "account",
  "work_order_comment", "work_order_material", "stock_movement", "work_order_attachment", ...tables];
export const query = `
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL TIME ZONE 'UTC';
SET LOCAL DateStyle = 'ISO, YMD';
SELECT jsonb_build_object(
  'revision', (SELECT revision FROM workforce.catalog_metadata WHERE id=1),
  'counts', jsonb_build_object(${counts.map(t =>
    "'" + t + "', (SELECT count(*) FROM workforce." + t + ")").join(", ")}),
  'catalog', jsonb_build_object(${tables.map(t =>
    "'" + t + "', (SELECT encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.id), '[]'::jsonb)::text, 'UTF8')), 'hex') FROM workforce." + t + " r)").join(", ")}),
  'files', (SELECT coalesce(jsonb_object_agg(stored_name::text, size_bytes), '{}'::jsonb)
            FROM workforce.work_order_attachment)
);
ROLLBACK;`;

// The database image is selected by immutable local ID. No source volume or host port.
const sandbox = `set -eu
umask 077
d=$(mktemp -d)
cat > "$d/archive"
initdb -D "$d/db" --no-locale -E UTF8 -U postgres --auth-local=trust --auth-host=reject >/dev/null
pg_ctl -D "$d/db" -l "$d/log" -o "-k $d -c listen_addresses='' " -w start >/dev/null
trap 'pg_ctl -D "$d/db" -m fast -w stop >/dev/null' EXIT
export PGHOST="$d" PGUSER=postgres
createdb wfm_verify
pg_restore --exit-on-error --no-owner --no-privileges -d wfm_verify "$d/archive"
psql -X -qAt -v ON_ERROR_STOP=1 -d wfm_verify -c "$1"`;

function check(ok, message) {
  if (!ok) throw new Error(message);
}
function docker(args, io = {}) {
  try {
    return execFileSync("docker", args, {
      cwd: root, encoding: "utf8", maxBuffer: 32 * 1024 * 1024,
      stdio: ["ignore", "pipe", "inherit"], ...io,
    })?.trim();
  } catch (e) {
    throw new Error("Docker adımı başarısız (" + args[0] + ", " + (e.code || e.status) + ").");
  }
}
function service(name) {
  const id = docker(["compose", "-f", "docker-compose.yaml", "--profile", "full",
    "ps", "--status", "running", "-q", name]);
  check(/^[a-f0-9]{64}$/.test(id), name + " için tek bir çalışan container gerekli.");
  return id;
}
function toFile(args, path) {
  const fd = openSync(path, "wx", 0o600);
  try {
    docker(args, { stdio: ["ignore", fd, "inherit"] });
  } finally {
    closeSync(fd);
  }
  check(statSync(path).size > 0, "Boş yedek dosyası.");
}
async function digest(path) {
  const hash = createHash("sha256");
  for await (const data of createReadStream(path)) hash.update(data);
  return hash.digest("hex");
}
function source(id) {
  return JSON.parse(docker(["exec", id, "psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1",
    "-U", "postgres", "-d", "mini_wfm", "-c", query]));
}
function restore(dir, image) {
  check(imageId.test(image), "PostGIS imaj kimliği geçersiz.");
  const fd = openSync(join(dir, "database.dump"), "r");
  try {
    return JSON.parse(docker(["run", "--rm", "-i", "--pull=never", "--network=none",
      "--user", "postgres", "--entrypoint", "sh", image, "-c", sandbox, "verify", query],
      { stdio: [fd, "pipe", "inherit"] }));
  } finally {
    closeSync(fd);
  }
}
export function compare(expected, actual) {
  check(Number.isInteger(expected.revision) && expected.revision === actual.revision,
    "Katalog sürümü uyuşmuyor.");
  for (const t of counts) {
    check(Number.isInteger(expected.counts[t]) && expected.counts[t] === actual.counts[t],
      "Kayıt sayısı uyuşmuyor: " + t);
  }
  for (const t of tables) {
    check(/^[0-9a-f]{64}$/.test(expected.catalog[t]) && expected.catalog[t] === actual.catalog[t],
      "Katalog içeriği uyuşmuyor: " + t);
  }
  check(Object.keys(actual.files).length === expected.counts.work_order_attachment &&
    Object.keys(expected.files).length === expected.counts.work_order_attachment,
    "Ek dosya sayısı uyuşmuyor.");
  for (const [id, size] of Object.entries(expected.files)) {
    check(uuid.test(id) && size > 0 && actual.files[id] === size, "Ek dosya bilgisi uyuşmuyor.");
  }
}
async function checkFiles(dir, record) {
  const path = join(dir, "database.dump");
  check(await digest(path) === record.sha256, "Veritabanı arşivi değişmiş.");
  for (const [id, size] of Object.entries(record.snapshot.files)) {
    check(uuid.test(id), "Geçersiz ek dosya adı.");
    const file = join(dir, "attachments", id);
    check(statSync(file).size === size && await digest(file) === record.attachments[id],
      "Ek dosya eksik veya değişmiş.");
  }
}
function report(dir, snapshot) {
  console.log("Doğrulama başarılı. Katalog sürümü", snapshot.revision);
  console.table(snapshot.counts);
  console.log("Yedek klasörü", dir);
}
async function create() {
  const pg = service("postgres");
  const image = docker(["inspect", "--format", "{{.Image}}", pg]);
  check(imageId.test(image), "PostGIS imajı bulunamadı.");
  const snapshot = source(pg);
  compare(snapshot, snapshot);
  const ids = Object.keys(snapshot.files);
  const app = ids.length ? service("workforce-service") : null;
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = mkdtempSync(join(base, "partial-" + stamp + "-"));
  console.log("1/3 PostgreSQL yedeği alınıyor.", dir);
  const path = join(dir, "database.dump");
  toFile(["exec", pg, "pg_dump", "-U", "postgres", "-d", "mini_wfm",
    "--format=custom", "--lock-wait-timeout=15s"], path);
  const record = { image, snapshot, sha256: await digest(path), attachments: {} };
  mkdirSync(join(dir, "attachments"), { mode: 0o700 });
  console.log("2/3 Kayıtlı ek dosyalar kopyalanıyor.", ids.length);
  for (const id of ids) {
    const file = join(dir, "attachments", id);
    const code = `const fs=require('node:fs');const p='/data/attachments/'+process.argv[1];
      if(process.env.ATTACHMENT_DIRECTORY!='/data/attachments'||!fs.lstatSync(p).isFile())process.exit(2);
      process.stdout.write(fs.readFileSync(p));`;
    toFile(["exec", app, "node", "-e", code, id], file);
    record.attachments[id] = await digest(file);
  }
  await checkFiles(dir, record);
  console.log("3/3 Geçici ve ağdan yalıtılmış PostgreSQL ortamında geri yükleme sınanıyor.");
  compare(snapshot, restore(dir, image));
  compare(snapshot, source(pg));
  writeFileSync(join(dir, "manifest.json"), JSON.stringify(record, null, 2),
    { flag: "wx", mode: 0o600 });
  const final = join(base, basename(dir).replace("partial-", "verified-"));
  check(!existsSync(final), "Yedek adı zaten var.");
  renameSync(dir, final);
  report(final, snapshot);
}
async function main(args) {
  check((args.length === 1 && args[0] === "create") ||
    (args.length === 2 && args[0] === "verify" && /^verified-[0-9TZ-]+-[A-Za-z0-9]{6}$/.test(args[1])),
    "Kullanım: node tools/backup.mjs create | verify verified-...");
  mkdirSync(base, { recursive: true, mode: 0o700 });
  const rel = relative(root, realpathSync(base));
  check(isAbsolute(rel) || rel === ".." || rel.startsWith(".." + sep), "Yedek klasörü proje içinde olamaz.");
  if (args[0] === "create") return create();
  const dir = join(base, args[1]);
  const record = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
  await checkFiles(dir, record);
  compare(record.snapshot, restore(dir, record.image));
  report(dir, record.snapshot);
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main(process.argv.slice(2)).catch((error) => {
    console.error("Doğrulama tamamlanamadı.", error.message);
    process.exitCode = 1;
  });
}
