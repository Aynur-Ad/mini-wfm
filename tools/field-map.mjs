import { ok } from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { openSync, closeSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dockerArgs } from './cleanup-rehearsal.mjs';
import {areas} from './field-orders.mjs';

const round=n=>Number(n.toFixed(6));
export const zones=areas.map(({name,lng,lat,staff,idx})=>{
  const ring=Array.from({length:12},(_,i)=>{
    const angle=i*Math.PI/6;
    return [round(lng+0.006*Math.cos(angle)),round(lat+0.0045*Math.sin(angle))];
  });
  ring.push(ring[0]);
  const points=staff.map((reg,i)=>{
    const angle=idx+2*Math.PI*i/staff.length;
    return {reg,x:round(lng+0.0018*Math.cos(angle)),y:round(lat+0.0014*Math.sin(angle))};
  });
  return {name,shape:{type:'Polygon',coordinates:[ring]},points};
});
export function mode(args,env){
  if(args.length===1&&args[0]==='preview')return 'preview';
  ok(env.DEMO_SEED_ENABLED==='true','Geçici yerel izin gerekli.');
  if(args.length===1&&args[0]==='refresh')return 'refresh';
  ok(args.length===2&&args[0]==='apply'&&args[1]==='--confirm-12-zones-60-points','Açık onay gerekli.');
  return 'apply';
}
export function sql(live=false,refresh=false){
 return `BEGIN;
SET LOCAL TIME ZONE 'Europe/Istanbul';
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
SET LOCAL standard_conforming_strings=on;
SET LOCAL mwfm.audit_context='{"actorId":null,"correlationId":"field-map-v1"}';
LOCK TABLE workforce.team_zone, workforce.workforce_user_location IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE workforce.team,workforce.workforce_user,workforce.shift,workforce.leave_request,workforce.work_order IN SHARE MODE;
CREATE TEMP TABLE regions ON COMMIT DROP AS
 SELECT t.id team_id,ST_SetSRID(ST_GeomFromGeoJSON(r.shape::text),4326)::geography boundary,r.points
 FROM jsonb_to_recordset('${JSON.stringify(zones).replaceAll("'","''")}'::jsonb)
 AS r(name text,shape jsonb,points jsonb) JOIN workforce.team t ON t.name=r.name AND t.is_active;
CREATE TEMP TABLE positions ON COMMIT DROP AS
 SELECT u.id person,r.team_id,ST_SetSRID(ST_MakePoint(p.x,p.y),4326)::geography pt,
 (SELECT max(least(now(),s.end_at-interval '10 minutes')) FROM workforce.shift s
   WHERE s.workforce_user_id=u.id AND s.start_at<=now()
   AND NOT EXISTS (SELECT FROM workforce.leave_request l WHERE l.workforce_user_id=u.id
     AND l.status='APPROVED' AND s.start_at::date BETWEEN l.start_date AND l.end_date)) stamp
 FROM regions r CROSS JOIN LATERAL jsonb_to_recordset(r.points) AS p(reg text,x float8,y float8)
 JOIN workforce.workforce_user u ON u.registration_number=p.reg AND u.is_active AND u.team_id=r.team_id;
DO $guard$
BEGIN
 IF current_database()<>'${live?'mini_wfm':'wfm_rehearsal'}' OR current_user<>'postgres'
    OR inet_server_addr() IS NOT NULL OR current_setting('port')<>'5432'
    OR (SELECT count(*) FROM regions)<>12 OR (SELECT count(DISTINCT person) FROM positions WHERE stamp IS NOT NULL)<>60
    OR (SELECT count(*) FROM workforce.team)<>12 OR (SELECT count(*) FROM workforce.workforce_user)<>60
    OR EXISTS (SELECT FROM regions a JOIN regions b ON a.team_id<b.team_id AND ST_Intersects(a.boundary,b.boundary))
 THEN RAISE EXCEPTION 'Check local database, roster, shifts and regions.'; END IF;
 ${refresh?`IF (SELECT count(*) FROM workforce.audit_log WHERE correlation_id='field-map-v1' AND entity_type='team_zone' AND action='INSERT')<>12
 OR (SELECT count(*) FROM regions r JOIN workforce.team_zone z USING(team_id)
      WHERE ST_Equals(z.area::geometry,r.boundary::geometry))<>12
 THEN RAISE EXCEPTION 'Original field map required.'; END IF;`:
 `IF EXISTS (SELECT FROM workforce.team_zone) OR EXISTS (SELECT FROM workforce.workforce_user_location)
 OR EXISTS (SELECT FROM workforce.audit_log WHERE correlation_id='field-map-v1')
 THEN RAISE EXCEPTION 'Existing zones or locations protected.'; END IF;`}
END $guard$;
${refresh?`UPDATE workforce.workforce_user_location l SET recorded_at=p.stamp,updated_at=now()
 FROM positions p WHERE l.workforce_user_id=p.person AND p.stamp=now() AND p.stamp>l.recorded_at
 AND ST_Equals(l.location::geometry,p.pt::geometry);`:
`INSERT INTO workforce.team_zone(team_id,area) SELECT team_id,boundary FROM regions;
INSERT INTO workforce.workforce_user_location(workforce_user_id,location,recorded_at)
 SELECT person,pt,stamp FROM positions;`}
SET CONSTRAINTS ALL IMMEDIATE;
DO $check$
BEGIN
 IF (SELECT count(*) FROM workforce.team_zone)<>12
 OR (SELECT count(*) FROM workforce.workforce_user_location)<>60
 ${refresh?'':`OR (SELECT count(*) FROM positions p JOIN workforce.workforce_user_location l ON l.workforce_user_id=p.person
 JOIN workforce.team_zone z ON z.team_id=p.team_id WHERE ST_Covers(z.area,l.location))<>60
 OR (SELECT count(*) FROM workforce.work_order)<>500
 OR EXISTS (SELECT FROM workforce.work_order w WHERE NOT EXISTS
 (SELECT FROM workforce.team_zone z WHERE (w.team_id IS NULL OR w.team_id=z.team_id) AND ST_Covers(z.area,w.location)))`}
 THEN RAISE EXCEPTION 'Unexpected count or location outside service area.'; END IF;
END $check$;
SELECT count(*) FROM positions WHERE stamp=now();
${live?'COMMIT':'ROLLBACK'};
SELECT '${live?'MAP_COMMITTED':'MAP_REHEARSED'}';`;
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
  if(action==='preview'){
    console.table(zones.map(z=>({ekip:z.name,konum:z.points.length})));
    return;
  }
  const refresh=action==='refresh';
  const pg=project();
  const out=run(process.execPath,[join(cwd,'tools','backup.mjs'),'create']);
  const name=out.match(/verified-[0-9TZ-]+-[A-Za-z0-9]{6}$/)?.[0];
  ok(name,'Yedek doğrulanamadı.');
  console.log('Harita öncesi doğrulanmış yedek:',name);
  const dir=join(homedir(),'WFM-Backups',name);
  const command=dockerArgs(JSON.parse(readFileSync(join(dir,'manifest.json'),'utf8')).image);
  command[command.length-1]=sql(false,refresh);
  const fd=openSync(join(dir,'database.dump'),'r');
  try {
    ok(run('docker',command,{stdio:[fd,'pipe','inherit']}).endsWith('MAP_REHEARSED'),'Prova tamamlanamadı.');
  } finally { closeSync(fd); }
  console.log('İzole prova başarılı.');
  ok(project()===pg,'Container değişti.');
  try {
    const result=run('docker',['exec','-i',pg,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','mini_wfm'],
      {input:sql(true,refresh),stdio:['pipe','pipe','inherit']});
    ok(result.endsWith('MAP_COMMITTED'),'COMMIT yanıtı yok.');
  } catch (e) {
    console.error('Tekrarlamadan önce haritayı kontrol edin.');
    throw e;
  }
  console.log('COMMIT doğrulandı • 12 bölge • 60 konum');
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  try{main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=1;}
}
