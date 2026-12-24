import test from "node:test";
import assert from "node:assert/strict";
import {folder, dockerArgs, statements, validate} from "./cleanup-rehearsal.mjs";

const name="verified-2026-12-24T12-17-29-499Z-y8Zyk0";
const image="sha256:"+"f".repeat(64);
function example(){
  const counts={work_order:2052,work_order_status_history:2087,work_order_comment:4,
    work_order_material:3,work_order_attachment:0,shift:815,leave_request:4,
    workforce_user_location:8,workforce_user:48,team:11,team_zone:5,audit_log:2252,
    account:4,warehouse:4,material:6,stock:1,stock_movement:1,notification_outbox:0,
    reason_code:9,cause_code:33,root_cause_code:97,solution_code:97,catalog_filter:98,
    revision:12,notifications:57,linked:12,keptTeam:1,vehicles:1,keptZones:1};
  const keys=["account","auth_session","reason_code","cause_code","root_cause_code","solution_code",
    "catalog_metadata","catalog_filter","warehouse","warehouse_link","material",
    "material_component","material_substitute","stock","stock_movement","notification_outbox"].map(k=>"workforce."+k);
  keys.push("notification.processed_event","team16","zone16","oldAudit","otherNotifications");
  const before={counts,protected:Object.fromEntries(keys.map(k=>[k,"c".repeat(64)]))};
  const after=structuredClone(before);
  Object.assign(after.counts,{work_order:0,work_order_status_history:0,work_order_comment:0,
    work_order_material:0,shift:0,leave_request:0,workforce_user_location:0,workforce_user:0,
    team:1,team_zone:1,audit_log:5500,notifications:45,linked:0});
  return [before,after];
}
test("Sadece doğrulanmış klasör adı kabul edilir",()=>{
  assert.equal(folder([name]),name);
  for (const args of [[],["../"+name],[name,"--apply"],["partial-123456"],["--confirm"]])
    assert.throws(()=>folder(args));
});
test("Geçici container port, ağ bağlantısı veya kaynak disk bağlamaz",()=>{
  const a=dockerArgs(image);
  assert.deepEqual(a.slice(0,10),["run","--rm","-i","--network=none","--pull=never","--user","postgres","--entrypoint","sh",image]);
  assert.equal(a.length,14);
  assert.match(a[11],/createdb wfm_rehearsal/);
  assert.doesNotMatch(a[11],/mini_wfm|docker exec/);
  assert.throws(()=>dockerArgs("postgres:latest"));
});
test("Hedef ve engel kontrolleri silmeden önce yapılır, işlem geri alınır",()=>{
  const guard=statements.split("DELETE FROM")[0];
  for(const pattern of [/current_database\(\) <> 'wfm_rehearsal'/,/inet_server_addr/,/stock_movement WHERE work_order_id IS NOT NULL/,/work_order_attachment/,/notification_outbox/,/team_id=16/])
    assert.match(guard,pattern);
  assert.match(statements,/ROLLBACK;$/);
  assert.doesNotMatch(statements,/\b(COMMIT|TRUNCATE|DROP)\b|DISABLE TRIGGER/i);
});
test("Kapsam dışındaki tablolar silme hedefi olamaz",()=>{
  assert.deepEqual(Array.from(statements.matchAll(/DELETE FROM ([\w.]+)/g),m=>m[1]),[
    "notification.notification","workforce.work_order_comment","workforce.work_order_material",
    "workforce.work_order_status_history","workforce.work_order","workforce.shift",
    "workforce.leave_request","workforce.workforce_user","workforce.team"]);
  assert.match(statements,/team WHERE id IN \(1,4,6,7,12,13,14,15,17,18\)/);
});
test("Beklenen sonuçta eski denetim kayıtları korunur ve yenileri eklenebilir",()=>validate(...example()));
test("Sayı aynı olsa bile korunan içerikte değişiklik reddedilir",()=>{
  for(const key of Object.keys(example()[0].protected)){
    const [a,b]=example(); b.protected[key]="d".repeat(64);
    assert.throws(()=>validate(a,b));
  }
});
test("Tanımlanan kapsam dışındaki yedek reddedilir",()=>{
  for(const key of ["work_order","workforce_user","shift","revision","stock_movement","work_order_attachment"]){
    const [a,b]=example();a.counts[key]++;assert.throws(()=>validate(a,b));
  }
});
test("Fazladan bildirim kaybı, kalan işler ve ekip-depo kopması reddedilir",()=>{
  for(const key of ["notifications","work_order","shift","team","keptTeam","vehicles","team_zone","linked"]){
    const [a,b]=example();b.counts[key]+=key==="notifications"?-1:1;assert.throws(()=>validate(a,b));
  }
});
