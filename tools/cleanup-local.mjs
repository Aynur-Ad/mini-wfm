// One-time, reviewed local demo cleanup. No restore into the source.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, closeSync, openSync, readFileSync, lstatSync,
  mkdirSync, copyFileSync, constants, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join, isAbsolute, relative, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { ok } from "node:assert/strict";
import { query as backupQuery, compare as compareBackup } from "./backup.mjs";
import { dockerArgs, validate, folder, keep, empty, fingerprint, status,
  setupSql, cleanupSql } from "./cleanup-rehearsal.mjs";

const root=realpathSync(fileURLToPath(new URL("../",import.meta.url)));
const base=join(homedir(),"WFM-Backups");
const original="verified-2026-12-24T12-17-29-499Z-y8Zyk0";
const confirmation="--confirm-2052-orders-48-people-10-teams";
const targetTables=[...empty.map(t=>"workforce."+t),"workforce.team","workforce.team_zone",
  "notification.notification"];
const targetHash=`SELECT jsonb_build_object(${targetTables.map(t=>`'${t}',${fingerprint(t)}`).join(",")})`;
const lockTables=[...targetTables,...keep,"workforce.audit_log"].sort().join(", ");
const snapshot=status.slice(0,-1);
const zoneGuard=`(SELECT count(*) FROM workforce.team_zone)=1 AND
  EXISTS (SELECT 1 FROM workforce.team_zone z JOIN workforce.team t ON t.id=z.team_id
          WHERE z.team_id=7 AND t.name='Devops Ekibi')`;

function command(program,args,options={}){
  try {
    return execFileSync(program,args,{cwd:root,encoding:"utf8",maxBuffer:16*1024*1024,
      stdio:["ignore","pipe","inherit"],...options})?.trim();
  } catch(e) { throw Error("Alt işlem başarısız: "+program+" ("+(e.code||e.status)+")."); }
}
const docker=(args,options)=>command("docker",args,options);
const compose=["compose","-f","docker-compose.yaml","--profile","full"];
function container(service){
  const id=docker([...compose,"ps","--status","running","-q",service]);
  ok(/^[0-9a-f]{64}$/.test(id),service+" çalışıyor olmalı.");
  return id;
}
export function checkLocal(endpoint) {
  ok(/^(unix:\/\/\/|npipe:\/\/\/\/\.\/pipe\/)/i.test(endpoint.replaceAll("\\","/")),
    "Yerel Docker Desktop veya Unix soketi gerekli.");
}
function checkProject(){
  checkLocal(process.env.DOCKER_HOST || docker(["context","inspect","--format","{{.Endpoints.docker.Host}}"]));
  const pg=container("postgres"), app=container("workforce-service"), redis=container("redis");
  const mount=docker(["inspect","--format",'{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}',pg]);
  ok(mount.endsWith("_postgres_data"),"Beklenen yerel PostgreSQL volume bulunamadı.");
  docker(["exec",app,"node","-e",`const v=process.env;
    if(v.APP_ENV!=="development"||v.DEMO_SEED_ENABLED!=="false"||
      v.DB_HOST!=="postgres"||v.DB_NAME!=="mini_wfm"||v.DB_PORT!=="5432")process.exit(8)`]);
  return {pg,app,redis};
}
async function digest(path){
  const hash=createHash("sha256");
  for await(const data of createReadStream(path)) hash.update(data);
  return hash.digest("hex");
}
async function rehearse(name){
  const dir=join(base,folder([name])),dump=join(dir,"database.dump");
  ok(lstatSync(dir).isDirectory()&&lstatSync(dump).isFile(),"Yedek klasörü veya arşivi bulunamadı.");
  const record=JSON.parse(readFileSync(join(dir,"manifest.json"),"utf8"));
  ok(await digest(dump)===record.sha256,"Arşiv özeti uyuşmuyor.");
  ok(!Object.keys(record.snapshot.files).length,"Ek dosya bulundu.");
  const args=dockerArgs(record.image);
  args[args.length-1]=rehearsalQuery(args.at(-1));
  const fd=openSync(dump,"r");
  let lines;
  try {
    lines=docker(args,{stdio:[fd,"pipe","inherit"]}).split(/\r?\n/);
  } finally {closeSync(fd);}
  return readRehearsal(lines,record);
}
// The backup uses a different catalog serialization from the internal protection checks.
export function rehearsalQuery(sql){
  return sql+`\nBEGIN READ ONLY;
    SET LOCAL TIME ZONE 'UTC';
    ${targetHash};
    SELECT CASE WHEN ${zoneGuard} THEN 1 ELSE 0 END;
    ROLLBACK;
    ${backupQuery}`;
}
export function readRehearsal(lines,record){
  ok(lines.length===5 && lines[3]==="1","Devops ekip bölgesi veya prova sonucu farklı.");
  const [before,after,targets]=lines.slice(0,3).map(line=>JSON.parse(line));
  validate(before,after);
  compareBackup(record.snapshot,JSON.parse(lines[4]));
  return {before,after,targets,record};
}
export function compareScope(old,current){
  for(const t of targetTables){
    ok(/^[a-f0-9]{64}$/.test(old.targets[t])&&old.targets[t]===current.targets[t],
      "Onaylanan veriler değişti: "+t+". Temizlik durdu.");
  }
  for(const k of Object.keys(old.before.protected)){
    if(["oldAudit","workforce.auth_session","workforce.account","notification.processed_event"].includes(k)) continue;
    ok(old.before.protected[k]===current.before.protected[k],"Korunan kayıt değişmiş: "+k);
  }
  const c=current.before.counts;
  for(const [k,n] of Object.entries({work_order_status_history:2087,leave_request:5,
    workforce_user_location:21,notifications:57,linked:57,team_zone:1,keptZones:0}))
    ok(c[k]===n,"İlişki sayısı farklı: "+k);
}
async function secondCopy(name,record){
  const destination=process.env.WFM_COPY_DIR || join(homedir(),"WFM-Recovery");
  ok(isAbsolute(destination),"WFM_COPY_DIR tam yol olmalı.");
  mkdirSync(destination,{recursive:true,mode:0o700});
  const real=realpathSync(destination);
  for(const parent of [root,realpathSync(base)]){
    const rel=relative(parent,real);
    ok(isAbsolute(rel)||rel===".."||rel.startsWith(".."+sep),"İkinci kopya ayrı bir dizinde olmalı.");
  }
  const target=join(real,name);
  mkdirSync(target,{mode:0o700});
  mkdirSync(join(target,"attachments"),{mode:0o700});
  for(const file of ["database.dump","manifest.json"]){
    const src=join(base,name,file),dst=join(target,file);
    copyFileSync(src,dst,constants.COPYFILE_EXCL);
    ok(await digest(src)===await digest(dst),"Yedek kopyası doğrulanamadı.");
  }
  ok(await digest(join(target,"database.dump"))===record.sha256,"Kopya arşivi değişti.");
  console.log("İkinci kopya doğrulandı:",target);
}

// Encode only numeric counts and lowercase hex digests. Never splice free-form user text.
function literal(obj){
  const data=JSON.stringify(obj);
  ok(/^[a-zA-Z0-9_.,{}":]+$/.test(data),"Beklenmeyen karşılaştırma bilgisi.");
  return "'"+data+"'::jsonb";
}
export function transaction(plan,commit=false){
  const after={...plan.after.counts};
  delete after.audit_log;
  return `BEGIN;
SET LOCAL lock_timeout='4s';
SET LOCAL statement_timeout='60s';
SET LOCAL idle_in_transaction_session_timeout='60s';
SET LOCAL TIME ZONE 'UTC';
DO $target$
BEGIN
  IF current_database()<>'${commit?'mini_wfm':'wfm_rehearsal'}' OR current_user<>'postgres' OR inet_server_addr() IS NOT NULL
    OR current_setting('port')<>'5432' OR pg_is_in_recovery() THEN
    RAISE EXCEPTION 'Unexpected database target';
  END IF;
END;
$target$;
LOCK TABLE ${lockTables} IN SHARE ROW EXCLUSIVE MODE;
${setupSql}
CREATE TEMP TABLE pre_state ON COMMIT DROP AS ${snapshot} AS data;
DO $before$
BEGIN
  IF NOT (${zoneGuard}) OR (SELECT data FROM pre_state) IS DISTINCT FROM ${literal(plan.before)}
    OR (${targetHash}) IS DISTINCT FROM ${literal(plan.targets)} THEN
    RAISE EXCEPTION 'Source differs from the rehearsed backup. No cleanup.';
  END IF;
END;
$before$;
${cleanupSql}
CREATE TEMP TABLE post_state ON COMMIT DROP AS ${snapshot} AS data;
DO $after$
DECLARE prev jsonb; result jsonb;
BEGIN
  SELECT data INTO prev FROM pre_state;
  SELECT data INTO result FROM post_state;
  IF (result->'protected') IS DISTINCT FROM (prev->'protected')
     OR ((result->'counts') - 'audit_log') IS DISTINCT FROM ${literal(after)}
     OR (result->'counts'->>'audit_log')::bigint < (prev->'counts'->>'audit_log')::bigint THEN
    RAISE EXCEPTION 'Protected rows or totals differ. Rolling back.';
  END IF;
END;
$after$;
SELECT data->'counts' FROM post_state;
${commit?"COMMIT":"ROLLBACK"};
SELECT '${commit?"WFM_COMMITTED":"WFM_ROLLED_BACK"}';\n`;
}
export function parse(args){
  if(args.length===1&&args[0]==="prepare")return {prepare:true};
  ok(args.length===3&&args[0]==="apply"&&args[2]===confirmation,
    "Kullanım: node tools/cleanup-local.mjs prepare veya belgelenen apply komutu.");
  const name=folder([args[1]]);
  ok(name!==original,"Önce yeni yedek oluşturun.");
  return {prepare:false,name};
}
function dryRun(name,plan){
  const args=dockerArgs(plan.record.image);
  args[args.length-1]=transaction(plan);
  const fd=openSync(join(base,name,"database.dump"),"r");
  try {
    const out=docker(args,{stdio:[fd,"pipe","inherit"]});
    ok(out.endsWith("WFM_ROLLED_BACK"),"İzole SQL provası doğrulanamadı.");
  }finally{closeSync(fd);}
}
export function checkAge(name,now=Date.now()){
  const time=Date.parse(name.slice(9,33).replace(/T(\d\d)-(\d\d)-(\d\d)-(\d{3})Z/,"T$1:$2:$3.$4Z"));
  ok(time<=now&&now-time<3600000,"Son bir saatte oluşturulmuş yeni yedek gerekli.");
}
async function main(args){
  const opts=parse(args);
  const {pg,redis}=checkProject();
  let name=opts.name;
  if(opts.prepare){
    console.log("Yeni yedek ve izole doğrulama başlatılıyor.");
    const out=command(process.execPath,[join(root,"tools","backup.mjs"),"create"]);
    const match=out.match(/(verified-[0-9TZ-]+-[A-Za-z0-9]{6})$/);
    ok(match,"Yeni yedek adı okunamadı.");
    name=folder([match[1]]);
    console.log("Yeni yedek:",name);
  }
  checkAge(name);
  console.log("Eski ve güncel yedeklerde temizlik kapsamı karşılaştırılıyor.");
  const old=await rehearse(original),plan=await rehearse(name);
  compareScope(old,plan);
  console.log("Kalıcı işlem öncesi son SQL provası geçici ortamda çalışıyor.");
  dryRun(name,plan);
  console.table(Object.keys(plan.before.counts).map(k=>({alan:k,önce:plan.before.counts[k],hedef:plan.after.counts[k]})));
  if(opts.prepare){
    console.log("Hazırlık tamamlandı. Asıl veritabanında silme yapılmadı.");
    console.log("Uygulama komutu: node tools/cleanup-local.mjs apply "+name+" "+confirmation);
    return;
  }
  checkAge(name);
  await secondCopy(name,plan.record);
  ok(pg===container("postgres")&&redis===container("redis"),"Container değişti.");
  let output;
  try {
    output=docker(["exec","-i",pg,"psql","-X","-qAt","-v","ON_ERROR_STOP=1",
      "-U","postgres","-d","mini_wfm"],{input:transaction(plan,true),stdio:["pipe","pipe","inherit"]});
    ok(output.endsWith("WFM_COMMITTED"),"COMMIT yanıtı alınamadı.");
  } catch(e){
    console.error("Sonucu demo-status ile kontrol edin. Komutu otomatik tekrarlamayın.");
    throw e;
  }
  console.log("COMMIT doğrulandı. Yerel demo kayıtları temizlendi.");
  try{
    ok(/^[01]$/.test(docker(["exec",redis,"redis-cli","--raw","DEL","mwfm:dashboard:summary"])));
    console.log("Dashboard özeti geçersiz kılındı. Tarayıcıyı yenileyin.");
  }catch{
    console.warn("Temizlik tamamlandı. Yalnızca dashboard:refresh komutunu çalıştırın.");
  }
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
