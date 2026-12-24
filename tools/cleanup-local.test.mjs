import test from "node:test";
import assert from "node:assert/strict";
import { rehearsalQuery, readRehearsal, checkAge, checkLocal, parse, transaction, compareScope } from "./cleanup-local.mjs";
import { cleanupSql, empty, statements } from "./cleanup-rehearsal.mjs";

const name="verified-2026-12-24T12-17-29-499Z-y8Zyk1";
const flag="--confirm-2052-orders-48-people-10-teams";
function sample(){
  const targets=Object.fromEntries([...empty,"team","team_zone"].map(k=>["workforce."+k,"a".repeat(64)]));
  targets["notification.notification"]="b".repeat(64);
  const before={counts:{work_order_status_history:2087,leave_request:5,workforce_user_location:21,
    notifications:57,linked:57,team_zone:1,keptZones:0},protected:{"workforce.reason_code":"e".repeat(64)}};
  return {targets,before,after:{counts:{team:1,shift:0,audit_log:5184}}};
}
test("Açık onay, tek ve yeni bir yedek gereklidir",()=>{
  assert.equal(parse(["prepare"]).prepare,true);
  assert.equal(parse(["apply",name,flag]).name,name);
  for(const args of [[],["apply",name],["apply",name,"--confirm"],["apply","../"+name,flag],
    ["apply",name.slice(0,-1)+"0",flag],["prepare",flag]])
    assert.throws(()=>parse(args));
});
test("Yerel Docker bağlantısı zorunludur",()=>{
  for(const s of ["unix:///var/run/docker.sock","npipe:////./pipe/dockerDesktopLinuxEngine"])checkLocal(s);
  for(const s of ["tcp://localhost:2375","ssh://remote",""]) assert.throws(()=>checkLocal(s));
});
test("Eski ve gelecekteki yedekler kabul edilmez",()=>{
  const stamp=Date.parse("2026-12-24T12:17:29.499Z");
  checkAge(name,stamp+30000);
  for(const time of [stamp-1,stamp+3600000])assert.throws(()=>checkAge(name,time));
});
test("Aynı sayıda kayıt değişse de içerik farkı işlemi durdurur",()=>{
  const s=sample();compareScope(s,structuredClone(s));
  for(const k of Object.keys(s.targets)){
    const changed=structuredClone(s);changed.targets[k]="c".repeat(64);
    assert.throws(()=>compareScope(s,changed));
  }
});
test("Katalog, izin veya ekip bölgesi farkı durdurur",()=>{
  const a=sample(),b=sample();
  b.before.protected["workforce.reason_code"]="f".repeat(64);
  assert.throws(()=>compareScope(a,b));
  for(const k of Object.keys(a.before.counts)){
    const c=sample();c.before.counts[k]++;
    assert.throws(()=>compareScope(a,c));
  }
});
test("Varsayılan SQL geçici hedefte geri alınır",()=>{
  const sql=transaction(sample());
  assert.match(sql,/current_database\(\)<>'wfm_rehearsal'/);
  assert.match(sql,/ROLLBACK;\s*SELECT 'WFM_ROLLED_BACK'/);
  assert.doesNotMatch(sql,/^COMMIT;/m);
});
test("Prova ile aynı adımlar, kilit ve karşılaştırmalar tek işlemde",()=>{
  const sql=transaction(sample(),true);
  assert.ok(statements.includes(cleanupSql));
  assert.ok(sql.includes(cleanupSql));
  assert.match(sql,/current_database\(\)<>'mini_wfm'/);
  const order=["BEGIN;","LOCK TABLE","CREATE TEMP TABLE pre_state","Source differs",
    "DELETE FROM","CREATE TEMP TABLE post_state","Protected rows","\nCOMMIT;","WFM_COMMITTED"];
  order.forEach((key,i)=>assert.ok(sql.indexOf(key)>(i?sql.indexOf(order[i-1]):-1)));
  assert.doesNotMatch(sql,/TRUNCATE|DISABLE TRIGGER|RESTART IDENTITY|DELETE FROM workforce\.account/);
});
test("Karşılaştırmaya serbest SQL metni eklenemez",()=>{
  const s=sample();s.targets.invalid="';SELECT 1;";
  assert.throws(()=>transaction(s,true));
});

import { query as backupQuery } from "./backup.mjs";

function fixture(){
  const catalog=Object.fromEntries(["reason_code","cause_code","root_cause_code",
    "solution_code","catalog_filter","catalog_metadata"].map(t=>[t,"d".repeat(64)]));
  const counts={work_order:2052,workforce_user:48,team:11,shift:815,account:4,work_order_comment:4,
    work_order_material:3,stock_movement:1,work_order_attachment:0,reason_code:9,cause_code:33,
    root_cause_code:97,solution_code:97,catalog_filter:98,catalog_metadata:1};
  const snapshot={revision:12,counts,catalog,files:{}};
  const before={counts:{...counts,...sample().before.counts,revision:12,keptTeam:1,vehicles:1,
    audit_log:2249,warehouse:4,material:6,stock:1,notification_outbox:0},protected:{}};
  delete before.counts.catalog_metadata;
  for(const key of [...Object.keys(catalog),"account","auth_session","warehouse","warehouse_link",
    "material","material_component","material_substitute","stock","stock_movement","notification_outbox"])
    before.protected["workforce."+key]="a".repeat(64);
  for(const key of ["notification.processed_event","team16","zone16","oldAudit","otherNotifications"])
    before.protected[key]="a".repeat(64);
  const after=structuredClone(before);
  for(const key of [...empty,"team_zone","linked","notifications"])after.counts[key]=0;
  Object.assign(after.counts,{team:1,audit_log:5184});
  return {snapshot,rows:[before,after,sample().targets,1,structuredClone(snapshot)]};
}
function read({rows,snapshot}){
  return readRehearsal(rows.map(r=>JSON.stringify(r)),{snapshot});
}
test("Yedek sorgusu geri alma sonrasında salt okunur çalışır",()=>{
  const sql=rehearsalQuery(statements);
  assert.ok(sql.startsWith(statements) && sql.endsWith(backupQuery));
  assert.match(backupQuery,/READ ONLY/);
  assert.match(backupQuery,/'catalog_metadata', \(SELECT count\(\*\) FROM workforce.catalog_metadata\)/);
});
test("Prova ve yedek farklı biçimlerde olsa da doğru yedek geçer",()=>{
  const data=fixture();
  assert.equal(read(data).before.counts.revision,12);
});
test("Gerçek metadata sayısı farkı ve eksik sonuç reddedilir",()=>{
  const data=fixture();
  data.rows[4].counts.catalog_metadata=2;
  assert.throws(()=>read(data),/catalog_metadata/);
  data.rows.pop();
  assert.throws(()=>read(data));
});
test("Katalog içeriği iki ayrı kontrolde korunur",()=>{
  for(const k of Object.keys(fixture().snapshot.catalog)){
    const a=fixture(),b=fixture();
    a.rows[4].catalog[k]="e".repeat(64);
    b.rows[1].protected["workforce."+k]="e".repeat(64);
    assert.throws(()=>read(a),/Katalog içeriği/);
    assert.throws(()=>read(b),/Korunan içerik/);
  }
});
