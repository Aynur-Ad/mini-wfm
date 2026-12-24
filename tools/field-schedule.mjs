import { ok } from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { openSync, closeSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dockerArgs } from './cleanup-rehearsal.mjs';
import { teams } from './field-roster.mjs';
import { HOLIDAYS } from '../workforce-service/src/shifts/calc/holidays.ts';

const day=86400000;
const iso=t=>new Date(t).toISOString().slice(0,10);
export const today=()=>iso(Date.now()+3*3600000);
export function plan(date=today()){
  const now=Date.parse(date+'T00:00:00Z');
  const monday=now-((new Date(now).getUTCDay()+6)%7+14)*day;
  const holidays=new Set(HOLIDAYS.map(h=>h.date));
  ok(monday>=Date.UTC(2026,0,1)&&monday+41*day<Date.UTC(2028,0,1),'Tatil takvimi kapsamı dışında.');
  const rows=teams.flatMap((team,i)=>team.members.map((member,j)=>{
    const offset=[0,0,2,2,1,1][j];
    const row={reg:member.registration_number,team:team.name,offset_day:offset,slot:j%2};
    if(j===0){
      const dates=Array.from({length:21},(_,k)=>iso(monday+(21+k)*day))
        .filter(d=>![0,6].includes(new Date(d).getUTCDay())&&!holidays.has(d));
      ok(dates.length>0,'İzin için uygun tarih yok.');
      row.leave_day=dates[Math.floor(i*dates.length/12)];
      row.decision=['APPROVED','PENDING','APPROVED','PENDING','APPROVED','REJECTED'][i%6];
      row.kind=i%3===0?'OTHER':'ANNUAL';
    }
    return row;
  }));
  return {date,start:iso(monday),end:iso(monday+41*day),rows};
}
export function mode(args,env){
  if(args.length===1 && args[0]==='preview')return 'preview';
  ok(args.length===2 && args[0]==='apply' && args[1]==='--confirm-1790-shifts-12-leaves'
    && env.DEMO_SEED_ENABLED==='true','Önizleme veya açık onay gerekli.');
  return 'apply';
}
export function sql(live=false,date=today()){
  const p=plan(date);
  return `BEGIN;
SET LOCAL TIME ZONE 'Europe/Istanbul';
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';
SET LOCAL standard_conforming_strings=on;
SET LOCAL mwfm.audit_context='{"actorId":null,"correlationId":"field-schedule-v1"}';
LOCK TABLE workforce.shift, workforce.leave_request IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE workforce.team, workforce.workforce_user, workforce.account IN SHARE MODE;
CREATE TEMP TABLE staff_plan ON COMMIT DROP AS
 SELECT u.id person,r.* FROM jsonb_to_recordset('${JSON.stringify(p.rows).replaceAll("'","''")}'::jsonb)
 AS r(reg text,team text,offset_day int,slot int,leave_day date,decision text,kind text)
 JOIN workforce.team t ON t.name=r.team AND t.is_active
 JOIN workforce.workforce_user u ON u.team_id=t.id AND u.registration_number=r.reg AND u.is_active;
CREATE TEMP TABLE actors ON COMMIT DROP AS
 SELECT (SELECT id FROM workforce.account WHERE is_active AND role IN ('ADMIN','PLANNER')
          ORDER BY (role='PLANNER') DESC,id LIMIT 1) creator,
        (SELECT id FROM workforce.account WHERE is_active AND role='ADMIN' ORDER BY id LIMIT 1) admin_id;
DO $guard$
BEGIN
 IF current_database()<>'${live?'mini_wfm':'wfm_rehearsal'}' OR current_user<>'postgres'
    OR inet_server_addr() IS NOT NULL OR current_setting('port')<>'5432'
    OR current_date<>DATE '${p.date}' OR EXISTS (SELECT FROM actors WHERE admin_id IS NULL)
    OR (SELECT count(DISTINCT person) FROM staff_plan)<>60
    OR (SELECT count(*) FROM workforce.workforce_user)<>60
    OR (SELECT count(*) FROM workforce.team)<>12
    OR EXISTS (SELECT FROM workforce.shift) OR EXISTS (SELECT FROM workforce.leave_request)
    OR EXISTS (SELECT FROM workforce.audit_log WHERE correlation_id='field-schedule-v1')
 THEN RAISE EXCEPTION 'Check local target, date, admin, roster and empty shifts/leaves.'; END IF;
END $guard$;
INSERT INTO workforce.leave_request
 (workforce_user_id,type,start_date,end_date,workdays,reason,status,created_by_id,
  decided_by_id,decided_at,decision_note,created_at)
 SELECT person,kind::workforce.leave_type,leave_day,leave_day,1,
 CASE WHEN kind='OTHER' THEN 'Kişisel işlem için izin talebi' ELSE 'Yıllık izin talebi' END,
 decision::workforce.leave_status,creator,
 CASE WHEN decision<>'PENDING' THEN admin_id END,
 CASE WHEN decision<>'PENDING' THEN now() END,
 CASE WHEN decision='REJECTED' THEN 'Ekip planı nedeniyle alternatif tarih gerekli.'
      WHEN decision='APPROVED' THEN 'Vardiya planına işlendi.' END,now()-interval '1 hour'
 FROM staff_plan CROSS JOIN actors WHERE leave_day IS NOT NULL ORDER BY leave_day;
WITH days AS (
 SELECT p.*,DATE '${p.start}'+d AS duty,(slot+d/7)%2 AS rotation
 FROM staff_plan p CROSS JOIN generate_series(0,41) AS g(d)
 WHERE d%7 BETWEEN offset_day AND offset_day+4
), slots AS (
 SELECT *,duty+CASE WHEN rotation=0 THEN time '07:00' ELSE time '13:00' END AS begins
 FROM days WHERE leave_day IS NULL OR decision='REJECTED' OR duty<>leave_day
)
INSERT INTO workforce.shift(workforce_user_id,start_at,end_at,note,created_by_id)
 SELECT person,begins,begins+interval '8 hours',
 CASE WHEN rotation=0 THEN 'Sabah saha vardiyası' ELSE 'Öğleden sonra saha vardiyası' END,creator
 FROM slots CROSS JOIN actors ORDER BY begins,person;
SET CONSTRAINTS ALL IMMEDIATE;
DO $check$
BEGIN
 IF (SELECT count(*) FROM workforce.shift)<>1790
    OR (SELECT count(*) FROM workforce.leave_request)<>12
    OR (SELECT count(*) FROM workforce.audit_log WHERE transaction_id=txid_current()
        AND correlation_id='field-schedule-v1' AND action='INSERT'
        AND entity_type IN ('shift','leave_request'))<>1802
    OR EXISTS (SELECT FROM workforce.shift s JOIN workforce.leave_request l USING(workforce_user_id)
       WHERE l.status IN ('PENDING','APPROVED') AND s.start_at::date BETWEEN l.start_date AND l.end_date)
    OR EXISTS (SELECT FROM workforce.shift GROUP BY workforce_user_id,date_trunc('week',start_at)
       HAVING count(*)>5)
    OR EXISTS (SELECT FROM (SELECT start_at,lag(end_at) OVER
       (PARTITION BY workforce_user_id ORDER BY start_at) AS prev FROM workforce.shift) x
       WHERE start_at-prev<interval '11 hours')
 THEN RAISE EXCEPTION 'Schedule validation failed.'; END IF;
END $check$;
${live?'COMMIT':'ROLLBACK'};
SELECT '${live?'SCHEDULE_COMMITTED':'SCHEDULE_REHEARSED'}';`;
}
const cwd=fileURLToPath(new URL('../',import.meta.url));
function run(cmd,args,options={}){
  try {
    return execFileSync(cmd,args,{cwd,encoding:'utf8',stdio:['ignore','pipe','inherit'],...options}).trim();
  } catch { throw Error(cmd+' işlemi başarısız. Üstteki hata mesajını kontrol edin.'); }
}
const docker=(...args)=>run('docker',args);
function service(name){
  const id=docker('compose','-f','docker-compose.yaml','--profile','full','ps','-q','--status','running',name);
  ok(/^[0-9a-f]{64}$/.test(id),name+' çalışıyor olmalı.');
  return id;
}
export function local(endpoint){
  ok(/^(unix:\/\/\/|npipe:\/\/\/\/\.\/pipe\/)/i.test(endpoint.replaceAll('\\','/')),'Yerel Docker gerekli.');
}
function project(){
  local(process.env.DOCKER_HOST || docker('context','inspect','--format','{{.Endpoints.docker.Host}}'));
  const pg=service('postgres');
  ok(docker('inspect','--format','{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}',pg).endsWith('_postgres_data'),'Yerel volume gerekli.');
  docker('exec',service('workforce-service'),'node','-e',
    'const e=process.env;if(e.APP_ENV!=="development"||e.DB_NAME!=="mini_wfm"||e.DB_HOST!=="postgres"||e.DB_PORT!=="5432")process.exit(8)');
  return pg;
}
function main(args){
  const action=mode(args,process.env);
  const p=plan();
  console.log(p.start,'–',p.end,'• 1790 vardiya • 6 onaylı, 4 bekleyen, 2 reddedilen izin');
  if(action==='preview')return;
  const pg=project();
  const out=run(process.execPath,[join(cwd,'tools','backup.mjs'),'create']);
  const name=out.match(/verified-[0-9TZ-]+-[A-Za-z0-9]{6}$/)?.[0];
  ok(name,'Yedek doğrulanamadı.');
  console.log('Vardiyalar öncesi doğrulanmış yedek:',name);
  const dir=join(homedir(),'WFM-Backups',name);
  const command=dockerArgs(JSON.parse(readFileSync(join(dir,'manifest.json'),'utf8')).image);
  command[command.length-1]=sql(false,p.date);
  const fd=openSync(join(dir,'database.dump'),'r');
  try {
    ok(run('docker',command,{stdio:[fd,'pipe','inherit']}).endsWith('SCHEDULE_REHEARSED'),'Prova tamamlanamadı.');
  } finally { closeSync(fd); }
  console.log('İzole prova başarılı.');
  ok(project()===pg,'Container değişti.');
  try {
    const result=run('docker',['exec','-i',pg,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','mini_wfm'],
      {input:sql(true,p.date),stdio:['pipe','pipe','inherit']});
    ok(result.endsWith('SCHEDULE_COMMITTED'),'COMMIT yanıtı yok.');
  } catch (e) {
    console.error('Tekrarlamadan önce node tools/demo-status.mjs ile kontrol edin.');
    throw e;
  }
  console.log('COMMIT doğrulandı • 1790 vardiya • 12 izin');
  try { ok(/^[01]$/.test(docker('exec',service('redis'),'redis-cli','--raw','DEL','mwfm:dashboard:summary'))); }
  catch { console.warn('Kayıt tamamlandı. Dashboard özetini yenileyin.'); }
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  try{main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=1;}
}
