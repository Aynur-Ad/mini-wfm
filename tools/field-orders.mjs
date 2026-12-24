import { ok } from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { openSync, closeSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dockerArgs } from './cleanup-rehearsal.mjs';


import { teams, batch as rosterBatch } from './field-roster.mjs';

// Approximate inland service areas, not customer addresses or surveyed sites.
const centers = {
  'Kadıköy':[40.986,29.064], 'Üsküdar':[41.019,29.066],
  'Ataşehir':[40.986,29.124], 'Maltepe':[40.941,29.139],
  'Ümraniye':[41.026,29.116], 'Kartal':[40.908,29.202],
  'Şişli':[41.067,28.99], 'Beşiktaş':[41.076,29.018],
  'Fatih':[41.014,28.943], 'Bakırköy':[40.983,28.87],
  'Beyoğlu':[41.0415,28.9776], 'Sarıyer':[41.145,29.025],
};
const specialties={
  'Arıza Müdahale':[5,6,7,21,22,23],
  'Şebeke Bakım':[1,5,24,27,28],
  'Trafo Bakım':[9,10,11,12,25],
  'Aydınlatma':[17,18,19,20],
  'Ölçüm ve Sayaç':[13,14,15,16],
  'Hat Bakım':[2,3,8,28],
};
export const areas=teams.map(({district,specialty,name,members},i)=>{
  const [lat,lng]=centers[district];
  return {idx:i,district,name,lat,lng,staff:members.map(m=>m.registration_number),
    causes:specialties[specialty].map(v=>'SBP-'+String(v).padStart(2,'0'))};
});
export const batch='field-orders-v1';
export function mode(args,env){
  if(args.length===1 && args[0]==='preview')return 'preview';
  ok(args.length===2 && args[0]==='apply' && args[1]==='--confirm-500-orders'
    && env.DEMO_SEED_ENABLED==='true','preview veya geçici izinle apply --confirm-500-orders gerekli.');
  return 'apply';
}
export function sql(live=false){
  return `BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';
SET LOCAL TIME ZONE 'Europe/Istanbul';
SET LOCAL standard_conforming_strings=on;
SET LOCAL mwfm.audit_context='{"actorId":null,"correlationId":"${batch}"}';
LOCK TABLE workforce.work_order, workforce.work_order_status_history IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE workforce.team, workforce.workforce_user, workforce.account, workforce.catalog_metadata,
 workforce.catalog_filter, workforce.reason_code, workforce.cause_code, workforce.root_cause_code,
 workforce.solution_code IN SHARE MODE;
CREATE TEMP TABLE areas ON COMMIT DROP AS
 SELECT a.*,t.id team_id FROM jsonb_to_recordset('${JSON.stringify(areas).replaceAll("'","''")}'::jsonb)
 AS a(idx int,district text,name text,lat float8,lng float8,staff text[],causes text[])
 JOIN workforce.team t ON t.name=a.name AND t.is_active;
CREATE TEMP TABLE planner ON COMMIT DROP AS
 SELECT id FROM workforce.account WHERE is_active AND role IN ('ADMIN','PLANNER')
 ORDER BY (role='PLANNER') DESC,id LIMIT 1;
DO $guard$
BEGIN
 IF current_database()<>'${live?'mini_wfm':'wfm_rehearsal'}' OR current_user<>'postgres'
    OR inet_server_addr() IS NOT NULL OR current_setting('port')<>'5432'
    OR EXISTS (SELECT FROM workforce.work_order)
    OR EXISTS (SELECT FROM workforce.work_order_status_history)
    OR EXISTS (SELECT FROM workforce.audit_log WHERE correlation_id='${batch}')
    OR NOT EXISTS (SELECT FROM planner)
 THEN RAISE EXCEPTION 'Expected local empty work orders and active planner/admin.'; END IF;
 IF (SELECT count(*) FROM areas)<>12 OR (SELECT count(*) FROM workforce.team)<>12
    OR NOT EXISTS (SELECT FROM areas WHERE idx=0 AND team_id=16)
    OR (SELECT count(*) FROM workforce.workforce_user)<>60
    OR (SELECT count(*) FROM areas a JOIN workforce.workforce_user u
         ON u.team_id=a.team_id AND u.registration_number=ANY(a.staff) AND u.is_active)<>60
    OR (SELECT count(*) FROM workforce.audit_log WHERE correlation_id='${rosterBatch}'
        AND entity_type IN ('team','workforce_user'))<>72
 THEN RAISE EXCEPTION 'Check field roster, teams and active staff.'; END IF;
 IF NOT EXISTS (SELECT FROM workforce.catalog_metadata WHERE id=1 AND revision=12)
 THEN RAISE EXCEPTION 'Catalog revision differs.'; END IF;
END $guard$;

CREATE TEMP TABLE chains ON COMMIT DROP AS
 SELECT a.idx,r.code reason,c.code cause,k.code root_code,s.code solution,
 c.name cause_name,k.name root_name,s.name solution_name,
 row_number() OVER by_area AS pos,count(*) OVER (PARTITION BY a.idx) AS size
 FROM areas a JOIN workforce.cause_code c ON c.code=ANY(a.causes)
 JOIN workforce.catalog_filter f ON f.cause_id=c.id
 JOIN workforce.reason_code r ON r.id=f.reason_id
 JOIN workforce.root_cause_code k ON k.id=f.root_cause_id
 JOIN workforce.solution_code s ON s.id=f.resolution_id
 WHERE f.is_active AND r.is_active AND c.is_active AND k.is_active AND s.is_active
 AND r.code=CASE
   WHEN c.code BETWEEN 'SBP-01' AND 'SBP-04' THEN 'ARZ-01'
   WHEN c.code BETWEEN 'SBP-05' AND 'SBP-08' THEN 'ARZ-02'
   WHEN c.code BETWEEN 'SBP-09' AND 'SBP-12' THEN 'ARZ-03'
   WHEN c.code BETWEEN 'SBP-13' AND 'SBP-16' THEN 'ARZ-04'
   WHEN c.code BETWEEN 'SBP-17' AND 'SBP-20' THEN 'ARZ-05'
   WHEN c.code BETWEEN 'SBP-21' AND 'SBP-24' THEN 'ARZ-06'
   ELSE 'ARZ-07' END
 WINDOW by_area AS (PARTITION BY a.idx ORDER BY k.code,c.code,s.code,f.id);
DO $coverage$
BEGIN
 IF (SELECT count(DISTINCT idx) FROM chains)<>12
 THEN RAISE EXCEPTION 'Missing active catalog chains for one or more teams.'; END IF;
END $coverage$;

CREATE TEMP TABLE plan ON COMMIT DROP AS
 WITH slots AS (
   SELECT n, n%12 idx, n/12 cycle,
    CASE WHEN n<440 AND n%22=(10+(n/22)*7)%22 THEN 'CANCELLED' WHEN n<440 THEN 'COMPLETED'
         WHEN n<452 THEN 'IN_PROGRESS' WHEN n<476 THEN 'ASSIGNED' ELSE 'OPEN' END state,
    CASE WHEN n<440 THEN date_trunc('day',now())-(88-n/5)*interval '1 day'
        +interval '7 hours'+(n%5*147+n*37%63)*interval '1 minute'
      WHEN n<452 THEN now()-(95+n*17%47)*interval '1 minute'
      WHEN n<476 THEN now()-(30+n*13%54)*interval '1 minute'
      ELSE now()-(3+n*7%25)*interval '1 minute' END started
   FROM generate_series(0,499) AS g(n)
 ), jobs AS (
   SELECT z.*,a.district,a.team_id,a.lng,a.lat,c.reason,c.cause,c.root_code,c.solution,
     c.cause_name,c.root_name,c.solution_name,
     CASE WHEN c.cause IN ('SBP-02','SBP-06','SBP-16','SBP-23') THEN 'URGENT'
       WHEN c.cause IN ('SBP-01','SBP-03','SBP-07','SBP-08','SBP-09','SBP-10','SBP-11','SBP-12','SBP-19','SBP-22') THEN 'HIGH'
       WHEN c.cause IN ('SBP-25','SBP-28','SBP-14') THEN 'LOW' ELSE 'MEDIUM' END urgency
   FROM slots z JOIN areas a USING(idx) JOIN chains c ON c.idx=z.idx AND c.pos=1+(z.cycle+z.idx)%c.size
 )
 SELECT j.*,p.id actor,
   started+(6+n*7%13)*interval '1 minute' assigned_at,
   started+(24+n*11%29)*interval '1 minute' onsite_at,
   started+(72+n*31%196)*interval '1 minute' finished_at,
   started+CASE urgency WHEN 'URGENT' THEN interval '4 hours' WHEN 'HIGH' THEN interval '8 hours'
     WHEN 'MEDIUM' THEN interval '24 hours' ELSE interval '48 hours' END deadline,
   ST_SetSRID(ST_MakePoint(lng+0.0034*cos(n*2.4)*(0.35+cycle/65.0),
                          lat+0.0025*sin(n*2.4)*(0.35+cycle/65.0)),4326)::geography point_geo,
   nextval(pg_get_serial_sequence('workforce.work_order','id'))::int AS oid_num
 FROM (SELECT * FROM jobs ORDER BY started,n) j CROSS JOIN planner p;

INSERT INTO workforce.work_order
 (id,code,title,description,priority,status,team_id,due_at,created_by_id,location,address,
  fault_code_version,reason_code,cause_code,root_cause_code,resolution_code,created_at,updated_at,version)
 SELECT oid_num,'IE-'||to_char(started AT TIME ZONE 'UTC','YYYY')||'-'||lpad(oid_num::text,greatest(5,length(oid_num::text)),'0'),
   left(district||' • '||cause_name,200),
   district||' bölgesinde '||cause_name||'. '||
    CASE state WHEN 'COMPLETED' THEN 'Tespit edilen neden: '||root_name||'. Uygulanan işlem: '||solution_name||'.'
      WHEN 'CANCELLED' THEN 'Aynı noktaya ait mükerrer ihbar kapatıldı.'
      WHEN 'IN_PROGRESS' THEN 'Yerinde inceleme ve ölçüm talebi.'
      WHEN 'ASSIGNED' THEN 'Saha kontrolü için ilgili ekibe iletildi.'
      ELSE 'İhbar üzerine saha kontrolü talebi.' END,
   urgency::workforce.work_order_priority_enum,state::workforce.work_order_status_enum,
   CASE WHEN state NOT IN ('OPEN','CANCELLED') THEN team_id END,deadline,actor,point_geo,
   district||' / İstanbul • Saha noktası '||(101+cycle),'edas-v2',reason,cause,
   CASE WHEN state='COMPLETED' THEN root_code END,CASE WHEN state='COMPLETED' THEN solution END,
   started,CASE state WHEN 'COMPLETED' THEN finished_at WHEN 'IN_PROGRESS' THEN onsite_at
                       WHEN 'OPEN' THEN started ELSE assigned_at END,
   CASE state WHEN 'COMPLETED' THEN 4 WHEN 'IN_PROGRESS' THEN 3 WHEN 'OPEN' THEN 1 ELSE 2 END
 FROM plan ORDER BY oid_num;

INSERT INTO workforce.work_order_status_history
 (work_order_id,from_status,to_status,team_id,reason,changed_by_id,changed_at)
 SELECT oid_num,h.prev,h.dest,h.tid,h.note,actor,h.stamp FROM plan
 CROSS JOIN LATERAL (VALUES
 (NULL,'OPEN',NULL,'Kayıt oluşturuldu',started,true),
 ('OPEN','CANCELLED',NULL,'Aynı noktaya ait mükerrer ihbar',assigned_at,state='CANCELLED'),
 ('OPEN','ASSIGNED',team_id,'Bölge ekibine atandı',assigned_at,state IN ('ASSIGNED','IN_PROGRESS','COMPLETED')),
 ('ASSIGNED','IN_PROGRESS',team_id,'Saha incelemesi başladı',onsite_at,state IN ('IN_PROGRESS','COMPLETED')),
 ('IN_PROGRESS','COMPLETED',team_id,left(solution_name,500),finished_at,state='COMPLETED')
 ) h(prev,dest,tid,note,stamp,include_row) WHERE h.include_row ORDER BY oid_num,h.stamp;
SET CONSTRAINTS ALL IMMEDIATE;
DO $check$
BEGIN
 IF (SELECT count(*) FROM workforce.work_order)<>500
    OR (SELECT count(*) FROM workforce.work_order_status_history)<>1828
    OR (SELECT count(*) FROM workforce.work_order WHERE status='COMPLETED')<>420
    OR (SELECT count(*) FROM workforce.work_order WHERE status='CANCELLED')<>20
    OR (SELECT count(*) FROM workforce.work_order WHERE status='OPEN')<>24
    OR (SELECT count(*) FROM workforce.work_order WHERE status='ASSIGNED')<>24
    OR (SELECT count(DISTINCT team_id) FROM workforce.work_order WHERE status='IN_PROGRESS')<>12
    OR EXISTS (SELECT FROM workforce.work_order w WHERE w.status='COMPLETED'
       AND NOT EXISTS (SELECT FROM chains c WHERE c.reason=w.reason_code AND c.cause=w.cause_code
        AND c.root_code=w.root_cause_code AND c.solution=w.resolution_code))
    OR (SELECT count(*) FROM workforce.audit_log WHERE transaction_id=txid_current()
       AND correlation_id='${batch}' AND entity_type='work_order' AND action='INSERT')<>500
    OR EXISTS (SELECT FROM workforce.work_order w
       LEFT JOIN LATERAL (SELECT * FROM workforce.work_order_status_history
          WHERE work_order_id=w.id ORDER BY changed_at DESC LIMIT 1) h ON true
       WHERE h.id IS NULL OR w.status::text<>h.to_status OR w.updated_at<>h.changed_at
          OR w.team_id IS DISTINCT FROM h.team_id OR w.updated_at>now() OR w.location IS NULL
          OR (w.status='COMPLETED') IS DISTINCT FROM (w.resolution_code IS NOT NULL))
 THEN RAISE EXCEPTION 'Work orders or histories failed validation.'; END IF;
END $check$;
SELECT status,count(*) FROM workforce.work_order GROUP BY status ORDER BY status;
${live?'COMMIT':'ROLLBACK'};
SELECT '${live?'ORDERS_COMMITTED':'ORDERS_REHEARSED'}';`;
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
  console.table(areas.map(a=>({ekip:a.name,ilçe:a.district})));
  console.log('500 iş • 420 tamamlandı • 20 iptal • 12 devam ediyor • 24 atandı • 24 açık');
  if(action==='preview')return console.log('Statik önizleme. Veritabanına bağlanılmadı.');
  const pg=project();
  const out=run(process.execPath,[join(cwd,'tools','backup.mjs'),'create']);
  const name=out.match(/verified-[0-9TZ-]+-[A-Za-z0-9]{6}$/)?.[0];
  ok(name,'Yedek doğrulanamadı.');
  console.log('İş emirleri öncesi doğrulanmış yedek:',name);
  const dir=join(homedir(),'WFM-Backups',name);
  const command=dockerArgs(JSON.parse(readFileSync(join(dir,'manifest.json'),'utf8')).image);
  command[command.length-1]=sql();
  const fd=openSync(join(dir,'database.dump'),'r');
  try {
    ok(run('docker',command,{stdio:[fd,'pipe','inherit']}).endsWith('ORDERS_REHEARSED'),'Prova tamamlanamadı.');
  } finally { closeSync(fd); }
  console.log('İzole prova başarılı.');
  ok(project()===pg,'Container değişti.');
  try {
    const result=run('docker',['exec','-i',pg,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','mini_wfm'],
      {input:sql(true),stdio:['pipe','pipe','inherit']});
    ok(result.endsWith('ORDERS_COMMITTED'),'COMMIT yanıtı yok.');
  } catch (e) {
    console.error('Tekrarlamadan önce node tools/demo-status.mjs ile kontrol edin.');
    throw e;
  }
  console.log('COMMIT doğrulandı • 500 iş emri • 1828 geçmiş kaydı');
  try { ok(/^[01]$/.test(docker('exec',service('redis'),'redis-cli','--raw','DEL','mwfm:dashboard:summary'))); }
  catch { console.warn('Kayıt tamamlandı. Dashboard özetini yenileyin.'); }
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  try{main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=1;}
}
