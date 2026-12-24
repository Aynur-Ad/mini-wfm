// Only the disposable restore is modified. No Compose, docker exec, host mounts or live mode.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, lstatSync, openSync, readFileSync, readSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ok } from "node:assert/strict";

const keep = [
  "account","auth_session","reason_code","cause_code","root_cause_code","solution_code",
  "catalog_metadata","catalog_filter","warehouse","warehouse_link","material",
  "material_component","material_substitute","stock","stock_movement","notification_outbox",
].map(t=>"workforce."+t).concat("notification.processed_event");
const empty = ["work_order","work_order_status_history","work_order_comment",
  "work_order_material","work_order_attachment","shift","leave_request",
  "workforce_user_location","workforce_user"];
const measured = [...empty,"team","team_zone","audit_log","account","warehouse","material",
  "stock","stock_movement","notification_outbox","reason_code","cause_code","root_cause_code",
  "solution_code","catalog_filter"];
const expected = {work_order:2052,workforce_user:48,team:11,shift:815,
  work_order_comment:4,work_order_material:3,work_order_attachment:0,
  stock_movement:1,stock:1,notification_outbox:0,account:4,warehouse:4,material:6,
  reason_code:9,cause_code:33,root_cause_code:97,solution_code:97,catalog_filter:98,revision:12};
const notificationMatch = `(
  n.workforce_user_id IN (SELECT id FROM workforce.workforce_user)
  OR (n.entity_type='WORK_ORDER' AND n.entity_id IN (SELECT id FROM workforce.work_order))
  OR (n.entity_type='LEAVE' AND n.entity_id IN (SELECT id FROM workforce.leave_request))
)`;
function fingerprint(table, predicate="TRUE") {
  return `(SELECT encode(sha256(convert_to(coalesce(string_agg(to_jsonb(r)::text, E'\\n'
    ORDER BY to_jsonb(r)::text COLLATE "C"),''),'UTF8')),'hex') FROM ${table} r WHERE ${predicate})`;
}
const preserved = Object.fromEntries(keep.map(t=>[t,fingerprint(t)]));
preserved.team16=fingerprint("workforce.team","r.id=16");
preserved.zone16=fingerprint("workforce.team_zone","r.team_id=16");
preserved.oldAudit=fingerprint("workforce.audit_log","r.id <= (SELECT last_id FROM rehearsal_limit)");
preserved.otherNotifications=fingerprint("notification.notification","NOT EXISTS (SELECT 1 FROM rehearsal_notifications t WHERE t.id=r.id)");
const status = `SELECT jsonb_build_object(
  'counts',jsonb_build_object(
    ${measured.map(t=>`'${t}',(SELECT count(*) FROM workforce.${t})`).join(",\n")},
    'revision',(SELECT revision FROM workforce.catalog_metadata WHERE id=1),
    'notifications',(SELECT count(*) FROM notification.notification),
    'linked',(SELECT count(*) FROM notification.notification n JOIN rehearsal_notifications t ON t.id=n.id),
    'keptTeam',(SELECT count(*) FROM workforce.team WHERE id=16 AND name='Saha Ekibi 1'),
    'vehicles',(SELECT count(*) FROM workforce.warehouse WHERE team_id=16 AND type='VEHICLE'),
    'keptZones',(SELECT count(*) FROM workforce.team_zone WHERE team_id=16)
  ),
  'protected',jsonb_build_object(${Object.entries(preserved).map(([k,v])=>`'${k}',${v}`).join(",\n")})
);`;

// Shared SQL: the local tool supplies its own target, snapshot and transaction checks.
export { keep, empty, fingerprint, status };
export const setupSql = `CREATE TEMP TABLE rehearsal_limit AS SELECT coalesce(max(id),0) last_id FROM workforce.audit_log;
CREATE TEMP TABLE rehearsal_notifications AS
  SELECT n.id FROM notification.notification n WHERE ${notificationMatch};`;
export const cleanupSql = `DELETE FROM notification.notification WHERE id IN (SELECT id FROM rehearsal_notifications);
DELETE FROM workforce.work_order_comment;
DELETE FROM workforce.work_order_material;
DELETE FROM workforce.work_order_status_history;
DELETE FROM workforce.work_order;
DELETE FROM workforce.shift;
DELETE FROM workforce.leave_request;
DELETE FROM workforce.workforce_user;
DELETE FROM workforce.team WHERE id IN (1,4,6,7,12,13,14,15,17,18);
SET CONSTRAINTS ALL IMMEDIATE;`;

export const statements = `BEGIN;
SET LOCAL statement_timeout='90s';
SET LOCAL TIME ZONE 'UTC';
DO $guard$
BEGIN
  IF current_database() <> 'wfm_rehearsal' OR inet_server_addr() IS NOT NULL THEN
    RAISE EXCEPTION 'Geçici prova ortamı gerekli';
  END IF;
  IF EXISTS (SELECT 1 FROM workforce.work_order_attachment)
    OR EXISTS (SELECT 1 FROM workforce.stock_movement WHERE work_order_id IS NOT NULL)
    OR EXISTS (SELECT 1 FROM workforce.notification_outbox)
    OR NOT EXISTS (SELECT 1 FROM workforce.warehouse WHERE team_id=16 AND type='VEHICLE')
    OR (SELECT array_agg(id ORDER BY id) FROM workforce.team)
       IS DISTINCT FROM ARRAY[1,4,6,7,12,13,14,15,16,17,18] THEN
    RAISE EXCEPTION 'Yedek ilişkileri önizlemeden farklı';
  END IF;
END;
$guard$;
${setupSql}
${status}
${cleanupSql}
${status}
ROLLBACK;`;

const script = `set -eu
umask 077
d=$(mktemp -d)
cat > "$d/archive"
initdb -D "$d/db" --no-locale -E UTF8 -U postgres --auth-local=trust --auth-host=reject >/dev/null
pg_ctl -D "$d/db" -l "$d/log" -o "-k $d -c listen_addresses='' " -w start >/dev/null
trap 'pg_ctl -D "$d/db" -m fast -w stop >/dev/null' EXIT
export PGHOST="$d" PGUSER=postgres
createdb wfm_rehearsal
pg_restore --exit-on-error --no-owner --no-privileges -d wfm_rehearsal "$d/archive"
printf '%s' "$1" | psql -X -qAt -v ON_ERROR_STOP=1 -d wfm_rehearsal`;

export function dockerArgs(image) {
  ok(/^sha256:[a-f0-9]{64}$/.test(image),"Geçersiz imaj kimliği.");
  return ["run","--rm","-i","--network=none","--pull=never","--user","postgres",
    "--entrypoint","sh",image,"-c",script,"rehearse",statements];
}
export function folder(args) {
  ok(args.length===1 && /^verified-[0-9TZ-]+-[a-zA-Z0-9]{6}$/.test(args[0]),
    "Yalnızca bir verified-... klasör adı girin. Canlı uygulama seçeneği yoktur.");
  return args[0];
}
export function validate(before,after) {
  const a=before.counts,b=after.counts;
  for(const k of Object.keys(expected)) ok(a[k]===expected[k],"Önizlemeyle uyuşmayan alan: "+k);
  for(const k of [...measured,"revision","notifications","linked","keptTeam","vehicles","keptZones"]) {
    ok([a[k],b[k]].every(v=>Number.isSafeInteger(v)&&v>=0),"Geçersiz sayaç: "+k);
  }
  for(const key of Object.keys(preserved)) {
    ok(/^[a-f0-9]{64}$/.test(before.protected[key]) &&
      before.protected[key]===after.protected[key],"Korunan içerik farklı: "+key);
  }
  for(const key of empty) ok(b[key]===0,"Kalan kayıt: "+key);
  for(const key of ["keptTeam","vehicles"]) ok(a[key]===1 && b[key]===1,"Ekip veya araç deposu farklı.");
  ok(b.team===1 && b.team_zone===a.keptZones,"Ekip ve bölge kontrolü başarısız.");
  ok(b.linked===0 && b.notifications===a.notifications-a.linked,"Bildirim sayısı uyuşmuyor.");
  ok(b.audit_log>=a.audit_log,"Denetim geçmişi eksildi.");
  for(const key of ["revision","account","stock","stock_movement","warehouse","material",
    "notification_outbox","reason_code","cause_code","root_cause_code","solution_code","catalog_filter"])
    ok(a[key]===b[key],"Korunan sayaç farklı: "+key);
}
function run(args) {
  const name=folder(args);
  const dir=join(homedir(),"WFM-Backups",name);
  const dump=join(dir,"database.dump"), manifest=join(dir,"manifest.json");
  ok(lstatSync(dir).isDirectory() && lstatSync(dump).isFile() && lstatSync(manifest).isFile(),
    "Normal bir yedek klasörü ve dosyaları gerekli.");
  const raw=readFileSync(manifest,"utf8");
  const record=JSON.parse(raw);
  const command=dockerArgs(record.image);
  console.log("1/2 Yedek yeniden doğrulanıyor. Çalışan veritabanına bağlanılmıyor.");
  execFileSync(process.execPath,[fileURLToPath(new URL("./backup.mjs",import.meta.url)),"verify",name],
    {stdio:["ignore","ignore","inherit"]});
  ok(readFileSync(manifest,"utf8")===raw,"Yedek bilgisi değişti.");
  const verifyFd=openSync(dump,"r");
  try {
    const hash=createHash("sha256"),chunk=Buffer.alloc(1024*1024);
    let pos=0,n;
    while((n=readSync(verifyFd,chunk,0,chunk.length,pos))>0){
      hash.update(chunk.subarray(0,n));
      pos+=n;
    }
    ok(hash.digest("hex")===record.sha256,"Yedek içeriği değişti.");
  } finally { closeSync(verifyFd); }
  const fd=openSync(dump,"r");
  try {
    console.log("2/2 Ayrı bir geçici PostgreSQL kopyasında temizlik provası yapılıyor.");
    const output=execFileSync("docker",command,{encoding:"utf8",stdio:[fd,"pipe","inherit"]});
    const rows=output.trim().split(/\r?\n/).map(line=>JSON.parse(line));
    ok(rows.length===2,"Önce ve sonra raporları bulunamadı.");
    validate(...rows);
    const [a,b]=rows.map(row=>row.counts);
    console.table(Object.keys(a).filter(k=>!["keptTeam","keptZones","linked","vehicles"].includes(k))
      .map(k=>({alan:k,önce:a[k],provada:b[k]})));
    console.log("PROVA BAŞARILI • Geçici işlem geri alındı. Asıl veritabanı ve yedek değişmedi.");
    console.log("16 numaralı ekip, araç deposu, katalog, hesaplar, stoklar ve önceki denetim kayıtları korundu.");
  } finally { closeSync(fd); }
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  try { run(process.argv.slice(2)); }
  catch(e){
    console.error("Prova tamamlanamadı.",e.status!=null ? "Alt işlem çıkış kodu "+e.status : e.message);
    process.exitCode=1;
  }
}
