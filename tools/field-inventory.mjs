import { ok } from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { openSync, closeSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dockerArgs } from './cleanup-rehearsal.mjs';

// Code, name, central, Kadıköy, Beşiktaş, vehicle, unit.
export const items=[
 ['KBL-316','Bakır enerji kablosu 3×16 mm²',850,240,180,20,'METER'],
 ['KBL-425','Alüminyum enerji kablosu 4×25 mm²',1200,350,400,0,'METER'],
 ['KBL-450','Alüminyum enerji kablosu 4×50 mm²',900,200,250,0,'METER'],
 ['KBL-470','Alüminyum enerji kablosu 4×70 mm²',750,160,180,0,'METER'],
 ['KBL-225','Aydınlatma kablosu 2×2,5 mm²',600,120,150,0,'METER'],
 ['TPR-016','Topraklama iletkeni 16 mm²',480,90,110,0,'METER'],
 ['BRU-050','Kablo koruma borusu 50 mm',360,80,65,0,'METER'],
 ['BRU-110','Çift cidarlı koruma borusu 110 mm',540,120,140,0,'METER'],
 ['SIG-063','NH bıçaklı sigorta 63 A',160,40,32,6],
 ['SIG-100','NH bıçaklı sigorta 100 A',140,28,40,4],
 ['SIG-160','NH bıçaklı sigorta 160 A',120,24,20,4],
 ['SIG-250','NH bıçaklı sigorta 250 A',90,14,16,0],
 ['SIG-YUV','NH sigorta altlığı',55,10,12,0],
 ['KLM-016','Branşman klemensi 16 mm²',240,50,45,12],
 ['KLM-035','Branşman klemensi 35 mm²',180,35,40,8],
 ['PBC-025','Bakır kablo pabucu 25 mm²',320,80,60,10],
 ['PBC-050','Bimetal kablo pabucu 50 mm²',220,45,50,0],
 ['IZL-BNT','Elektrik izolasyon bandı',300,60,70,12],
 ['IZL-MKR','Isı ile daralan makaron',200,50,42,5,'METER'],
 ['BAG-300','UV dayanımlı kablo bağı 300 mm',1800,350,450,50],
 ['AYD-060','LED yol armatürü 60 W',80,18,22,0],
 ['AYD-100','LED yol armatürü 100 W',65,12,16,0],
 ['AYD-FOT','Dış ortam fotoseli',95,16,24,0],
 ['AYD-ZMR','Astronomik zaman rölesi',38,8,9,0],
 ['AYD-KNT','Aydınlatma kontaktörü 40 A',44,10,12,0],
 ['AYD-SUR','LED armatür sürücüsü 60 W',72,15,18,0],
 ['SYC-MON','Monofaze elektronik sayaç',115,26,30,0],
 ['SYC-TRI','Trifaze elektronik sayaç',85,16,20,0],
 ['SYC-MHR','Numaralı sayaç mührü',1500,260,320,0],
 ['SYC-MDM','OSOS haberleşme modemi',55,9,12,0],
 ['SYC-ANT','Harici modem anteni',80,14,16,0],
 ['OLC-200','Ölçü akım trafosu 200/5 A',48,9,12,0],
 ['TRF-BSJ','Dağıtım trafosu AG buşingi',45,6,8,0],
 ['TRF-CNT','Trafo kapak contası',32,5,6,0],
 ['TRF-YAG','Trafo izolasyon yağı',480,65,70,0,'KG'],
 ['TRF-NEM','Nem tutucu silika jel',42,7.5,6.5,0,'KG'],
 ['HAT-IZL','Polimer askı izolatörü',96,14,24,0],
 ['HAT-ASK','Havai hat askı kelepçesi',125,25,35,0],
 ['HAT-GRG','Gergi kelepçesi',85,18,20,0],
 ['HAT-PRF','Dağıtım tipi parafudr',64,12,16,0],
].map(([code,name,central,kadikoy,besiktas,vehicle,unit='PIECE'])=>
 ({code,name,central,kadikoy,besiktas,vehicle,unit}));
export function mode(args,env){
  if(args.length===1 && args[0]==='preview')return 'preview';
  ok(env.DEMO_SEED_ENABLED==='true','Geçici yerel izin gerekli.');
  if(args.length===1 && args[0]==='sync')return 'sync';
  ok(args.length===2 && args[0]==='apply' && args[1]==='--confirm-40-materials-130-entries','Açık onay gerekli.');
  return 'apply';
}
export function sql(live=false){
 return `BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
SET LOCAL standard_conforming_strings=on;
LOCK TABLE workforce.material,workforce.stock,workforce.stock_movement IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE workforce.warehouse,workforce.account IN SHARE MODE;
CREATE TEMP TABLE products ON COMMIT DROP AS
 SELECT * FROM jsonb_to_recordset('${JSON.stringify(items).replaceAll("'","''")}'::jsonb)
 AS p(code text,name text,unit text,central numeric,kadikoy numeric,besiktas numeric,vehicle numeric);
CREATE TEMP TABLE owner_account ON COMMIT DROP AS
 SELECT id FROM workforce.account WHERE is_active AND role IN ('ADMIN','PLANNER')
 ORDER BY (role='PLANNER') DESC,id LIMIT 1;
DO $guard$
BEGIN
 IF current_database()<>'${live?'mini_wfm':'wfm_rehearsal'}' OR current_user<>'postgres'
    OR inet_server_addr() IS NOT NULL OR current_setting('port')<>'5432'
    OR NOT EXISTS (SELECT FROM owner_account)
    OR (SELECT count(*) FROM workforce.warehouse)<>4
    OR (SELECT count(*) FROM workforce.warehouse WHERE active AND (
       (type='CENTRAL' AND code='MERKEZ') OR (type='REGIONAL' AND code IN ('BOLGE-K','BOLGE-B'))
       OR (type='VEHICLE' AND code='ARAC-1' AND team_id=16)))<>4
 THEN RAISE EXCEPTION 'Check local target, actor and four active warehouses.'; END IF;
 IF (SELECT count(*) FROM workforce.material)<>6
    OR EXISTS (SELECT FROM products p JOIN workforce.material m ON m.code=p.code OR lower(m.name)=lower(p.name))
 THEN RAISE EXCEPTION 'Expected six original materials and no duplicates.'; END IF;
END $guard$;
INSERT INTO workforce.material(code,name,unit)
 SELECT code,name,unit FROM products ORDER BY code;
CREATE TEMP TABLE entries ON COMMIT DROP AS
 SELECT m.id material_id,w.id warehouse_id,v.qty FROM products p
 JOIN workforce.material m ON m.code=p.code
 CROSS JOIN LATERAL (VALUES ('MERKEZ',p.central),('BOLGE-K',p.kadikoy),
   ('BOLGE-B',p.besiktas),('ARAC-1',p.vehicle)) AS v(depot,qty)
 JOIN workforce.warehouse w ON w.code=v.depot WHERE v.qty>0;
INSERT INTO workforce.stock(warehouse_id,material_id,quantity)
 SELECT warehouse_id,material_id,qty FROM entries;
INSERT INTO workforce.stock_movement(type,material_id,to_warehouse_id,quantity,actor_id,note)
 SELECT 'IN',material_id,warehouse_id,qty,a.id,'Saha malzemeleri açılış sayımı'
 FROM entries CROSS JOIN owner_account a ORDER BY warehouse_id,material_id;
SET CONSTRAINTS ALL IMMEDIATE;
DO $check$
BEGIN
 IF (SELECT count(*) FROM workforce.material)<>46 OR (SELECT count(*) FROM entries)<>130
 OR (SELECT count(*) FROM entries e JOIN workforce.stock s USING(warehouse_id,material_id)
   JOIN workforce.stock_movement h ON h.to_warehouse_id=e.warehouse_id AND h.material_id=e.material_id
   WHERE h.type='IN' AND h.quantity=e.qty AND s.quantity=e.qty)<>130
 THEN RAISE EXCEPTION 'Stock reconciliation failed.'; END IF;
END $check$;
${live?'COMMIT':'ROLLBACK'};
SELECT '${live?'INVENTORY_COMMITTED':'INVENTORY_REHEARSED'}';`;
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
// Replay current snapshots only. No Neo4j reset.
export function syncScript(){
 return `import 'reflect-metadata';
import {DataSource} from 'typeorm';
import {ConfigService} from '@nestjs/config';
import {GraphExportService} from './dist/inventory/graph-export.service.js';
import {InventoryEventsPublisher} from './dist/inventory/inventory-events.publisher.js';
const e=process.env;
if(e.APP_ENV!=='development'||e.DB_HOST!=='postgres'||e.DB_NAME!=='mini_wfm')throw Error('Unexpected target');
const db=new DataSource({type:'postgres',host:e.DB_HOST,port:5432,username:e.DB_USER,password:e.DB_PASSWORD,database:e.DB_NAME});
await db.initialize();
const pub=new InventoryEventsPublisher(new GraphExportService(db),new ConfigService(e));
let failed=false;
pub.logger.error=()=>{failed=true};
try{
 const rows=await db.query('SELECT id FROM workforce.material WHERE code=ANY($1::text[]) ORDER BY id',[${JSON.stringify(items.map(m=>m.code))}]);
 if(rows.length!==40)throw Error('Missing materials');
 for(const row of rows){await pub.changed('materialChanged',row.id);if(failed)throw Error('Material event failed');}
 for(const row of await db.query('SELECT id FROM workforce.warehouse ORDER BY id')){
   await pub.changed('stockChanged',row.id);if(failed)throw Error('Stock event failed');
 }
} finally {pub.onModuleDestroy();await db.destroy();}`;
}
function sync(){
  try{
    run('docker',['exec','-i',service('workforce-service'),'node','--input-type=module','-'],
      {input:syncScript(),stdio:['pipe','pipe','inherit']});
    console.log('Graf güncelleme olayları gönderildi.');
  }catch{
    console.error('Graf aktarımı doğrulanamadı. apply tekrarlanmaz, yalnızca sync çalıştırın.');
    process.exitCode=1;
  }
}
function main(args){
  const action=mode(args,process.env);
  console.log('40 yeni malzeme • 4 depo • 130 stok girişi');
  if(action==='preview'){console.table(items);return;}
  if(action==='sync'){project();sync();return;}
  const pg=project();
  const out=run(process.execPath,[join(cwd,'tools','backup.mjs'),'create']);
  const name=out.match(/verified-[0-9TZ-]+-[A-Za-z0-9]{6}$/)?.[0];
  ok(name,'Yedek doğrulanamadı.');
  console.log('Envanter öncesi doğrulanmış yedek:',name);
  const dir=join(homedir(),'WFM-Backups',name);
  const command=dockerArgs(JSON.parse(readFileSync(join(dir,'manifest.json'),'utf8')).image);
  command[command.length-1]=sql(false);
  const fd=openSync(join(dir,'database.dump'),'r');
  try {
    ok(run('docker',command,{stdio:[fd,'pipe','inherit']}).endsWith('INVENTORY_REHEARSED'),'Prova tamamlanamadı.');
  } finally { closeSync(fd); }
  console.log('İzole prova başarılı.');
  ok(project()===pg,'Container değişti.');
  try {
    const result=run('docker',['exec','-i',pg,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','mini_wfm'],
      {input:sql(true),stdio:['pipe','pipe','inherit']});
    ok(result.endsWith('INVENTORY_COMMITTED'),'COMMIT yanıtı yok.');
  } catch (e) {
    console.error('Tekrarlamadan önce envanter ekranında stok hareketlerini kontrol edin.');
    throw e;
  }
  console.log('COMMIT doğrulandı • 46 malzeme • 130 yeni stok girişi');
  sync();
  try { ok(/^[01]$/.test(docker('exec',service('redis'),'redis-cli','--raw','DEL','mwfm:dashboard:summary'))); }
  catch { console.warn('Kayıt tamamlandı. Dashboard özetini yenileyin.'); }
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  try{main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=1;}
}
