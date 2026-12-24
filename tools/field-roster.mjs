import { ok } from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { openSync, closeSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dockerArgs } from './cleanup-rehearsal.mjs';

const groups = [
  ['Kadıköy', 'Arıza Müdahale', 'Alçak gerilim kesintileri ve servis hattı arızaları',
    'Derya Aydın,Emre Karaca,Onur Şahin,Burak Koç,Ayşe Aksoy,Mert Keskin'],
  ['Üsküdar', 'Şebeke Bakım', 'Yer altı kabloları ve saha dağıtım panolarının bakımı',
    'Oğuz Kaya,Melis Yıldırım,Tolga Özkan,Esra Korkmaz,Serkan Dinç'],
  ['Ataşehir', 'Trafo Bakım', 'Trafo merkezlerinde periyodik kontrol ve bakım',
    'Ece Çetin,Hasan Yalçın,Barış Güner,Selin Taş,Kerem Aras'],
  ['Maltepe', 'Aydınlatma', 'Cadde aydınlatması ve armatür arızaları',
    'Kaan Demir,Aslı Kurt,İsmail Ergin,Ceren Ekinci'],
  ['Ümraniye', 'Arıza Müdahale', 'Dağıtım hatlarında kesinti tespiti ve onarım',
    'Arda Yılmaz,Elif Şen,Deniz Uçar,Caner Bulut,Ömer Sezer,Nisa Çakır'],
  ['Kartal', 'Ölçüm ve Sayaç', 'Sayaç bağlantıları ve ölçüm devrelerinin kontrolü',
    'Gökhan Avcı,Buse Yavuz,Ali Kılıç,Seda Polat'],
  ['Şişli', 'Arıza Müdahale', 'Bina beslemeleri ve kablo arızalarına müdahale',
    'Murat Özdemir,İpek Akın,Ozan Kalkan,Fırat Güneş,Gizem Acar,Erhan Bozkurt'],
  ['Beşiktaş', 'Aydınlatma', 'Sokak aydınlatması ve kumanda panosu kontrolleri',
    'Umut Çelik,Tuğçe Aslan,Volkan Işık,Bahar Çınar'],
  ['Fatih', 'Şebeke Bakım', 'Kablo ek noktaları ve dağıtım kutularının bakımı',
    'Hakan Doğan,Yağmur Özcan,Eren Toprak,Selçuk Bilgin,Nehir Yüksel'],
  ['Bakırköy', 'Trafo Bakım', 'Dağıtım trafolarında termal kontrol ve bakım',
    'Cem Arslan,İrem Bayram,Levent Sönmez,Dilan Yıldız,Sinan Kara'],
  ['Beyoğlu', 'Ölçüm ve Sayaç', 'Sayaç arızaları ve ölçüm doğrulama işlemleri',
    'Alper Tekin,Pelin Çalışkan,Yusuf Eren,Merve Ateş'],
  ['Sarıyer', 'Hat Bakım', 'Havai hat, direk ve izolatör kontrolleri',
    'Berk Aydın,Sevgi Tunç,Selim Yılmaz,Çağla Öztürk,Efe Karataş,İlker Kaplan'],
];

export const teams = groups.map(([district, specialty, description, names], i) => ({
  district, specialty, name: district+' '+specialty+' Ekibi', description,
  members: names.split(',').map((name,j) => {
    const [first_name,last_name] = name.split(' ');
    return { first_name,last_name,registration_number:'PR-'+(21001+i*100+j) };
  })
}));
export const batch = 'field-roster-v1';
export function sql(live=false) {
  const data=JSON.stringify(teams).replaceAll("'","''");
  return `BEGIN;
SET LOCAL lock_timeout='4s';
SET LOCAL statement_timeout='45s';
SET LOCAL standard_conforming_strings=on;
SET LOCAL mwfm.audit_context='{"actorId":null,"correlationId":"${batch}"}';
LOCK TABLE workforce.team, workforce.workforce_user IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE workforce.warehouse, workforce.work_order, workforce.shift, workforce.team_zone,
 workforce.catalog_metadata IN SHARE MODE;
DO $guard$
BEGIN
 IF current_database()<>'${live?'mini_wfm':'wfm_rehearsal'}' OR current_user<>'postgres'
    OR inet_server_addr() IS NOT NULL OR current_setting('port')<>'5432'
    OR (SELECT count(*) FROM workforce.team)<>1
    OR NOT EXISTS (SELECT FROM workforce.team WHERE id=16 AND name='Saha Ekibi 1' AND is_active)
    OR (SELECT count(*) FROM workforce.warehouse WHERE team_id=16 AND type='VEHICLE')<>1
    OR EXISTS (SELECT FROM workforce.workforce_user)
    OR EXISTS (SELECT FROM workforce.work_order)
    OR EXISTS (SELECT FROM workforce.team_zone)
    OR EXISTS (SELECT FROM workforce.shift)
    OR EXISTS (SELECT FROM workforce.audit_log WHERE correlation_id='${batch}')
    OR NOT EXISTS (SELECT FROM workforce.catalog_metadata WHERE id=1 AND revision=12)
 THEN RAISE EXCEPTION 'Expected clean local database. No changes.'; END IF;
END $guard$;
CREATE TEMP TABLE roster ON COMMIT DROP AS
 SELECT * FROM jsonb_to_recordset('${data}'::jsonb)
 AS r(district text,name text,description text,members jsonb);
UPDATE workforce.team t SET name=r.name,description=r.description,updated_at=now()
 FROM roster r WHERE t.id=16 AND r.district='Kadıköy';
INSERT INTO workforce.team(name,description)
 SELECT name,description FROM roster WHERE district<>'Kadıköy' ORDER BY name;
INSERT INTO workforce.workforce_user(first_name,last_name,registration_number,team_id)
 SELECT p.first_name,p.last_name,p.registration_number,t.id
 FROM roster r JOIN workforce.team t ON r.name=t.name
 CROSS JOIN LATERAL jsonb_to_recordset(r.members)
 AS p(first_name text,last_name text,registration_number text)
 ORDER BY p.registration_number;
SET CONSTRAINTS ALL IMMEDIATE;
DO $check$
BEGIN
 IF (SELECT count(*) FROM workforce.team)<>12
    OR (SELECT count(*) FROM workforce.workforce_user)<>60
    OR NOT EXISTS (SELECT FROM workforce.team t JOIN workforce.warehouse w ON w.team_id=t.id
       WHERE t.id=16 AND t.name='Kadıköy Arıza Müdahale Ekibi' AND w.type='VEHICLE')
    OR EXISTS (SELECT FROM roster r CROSS JOIN LATERAL jsonb_to_recordset(r.members)
         AS p(first_name text,last_name text,registration_number text)
       LEFT JOIN workforce.team t ON r.name=t.name AND t.is_active
       LEFT JOIN workforce.workforce_user u ON u.team_id=t.id AND u.is_active
         AND u.registration_number=p.registration_number AND u.first_name=p.first_name AND u.last_name=p.last_name
       WHERE u.id IS NULL)
    OR (SELECT count(*) FROM workforce.audit_log WHERE correlation_id='${batch}'
        AND transaction_id=txid_current() AND entity_type IN ('team','workforce_user'))<>72
 THEN RAISE EXCEPTION 'Roster validation failed.'; END IF;
END $check$;
${live?'COMMIT':'ROLLBACK'};
SELECT '${live?'ROSTER_COMMITTED':'ROSTER_REHEARSED'}';`;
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
export function mode(args,env){
  if(args.length===1 && args[0]==='preview')return 'preview';
  ok(args.length===2 && args[0]==='apply' && args[1]==='--confirm-12-teams-60-people'
    && env.DEMO_SEED_ENABLED==='true','Önizleme için preview, uygulama için belgelenen geçici izin ve onay gerekli.');
  return 'apply';
}
function main(args){
  const action=mode(args,process.env);
  console.table(teams.map(t=>({ekip:t.name,personel:t.members.length,görev:t.description})));
  if(action==='preview')return console.log('12 ekip • 60 personel • Veritabanına bağlanılmadı.');
  const pg=project();
  const out=run(process.execPath,[join(cwd,'tools','backup.mjs'),'create']);
  const name=out.match(/verified-[0-9TZ-]+-[A-Za-z0-9]{6}$/)?.[0];
  ok(name,'Yedek doğrulanamadı.');
  console.log('Temizlik sonrası doğrulanmış yedek:',name);
  const dir=join(homedir(),'WFM-Backups',name);
  const command=dockerArgs(JSON.parse(readFileSync(join(dir,'manifest.json'),'utf8')).image);
  command[command.length-1]=sql();
  const fd=openSync(join(dir,'database.dump'),'r');
  try {
    ok(run('docker',command,{stdio:[fd,'pipe','inherit']}).endsWith('ROSTER_REHEARSED'),'Prova tamamlanamadı.');
  } finally { closeSync(fd); }
  console.log('İzole prova başarılı.');
  ok(project()===pg,'Container değişti.');
  try {
    const result=run('docker',['exec','-i',pg,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','mini_wfm'],
      {input:sql(true),stdio:['pipe','pipe','inherit']});
    ok(result.endsWith('ROSTER_COMMITTED'),'COMMIT yanıtı yok.');
  } catch (e) {
    console.error('Tekrarlamadan önce node tools/demo-status.mjs ile kontrol edin.');
    throw e;
  }
  console.log('COMMIT doğrulandı • 12 ekip • 60 personel');
  try { ok(/^[01]$/.test(docker('exec',service('redis'),'redis-cli','--raw','DEL','mwfm:dashboard:summary'))); }
  catch { console.warn('Kayıt tamamlandı. Dashboard özetini yenileyin.'); }
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  try{main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=1;}
}
