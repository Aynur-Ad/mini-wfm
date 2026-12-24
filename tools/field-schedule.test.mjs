import test from 'node:test';
import assert from 'node:assert/strict';
import {plan,mode,sql} from './field-schedule.mjs';
import {HOLIDAYS} from '../workforce-service/src/shifts/calc/holidays.ts';
const date='2026-12-24';
for(const anchor of [date,'2027-01-01','2027-03-03','2027-05-12']){
 test('Kadro, tatil, izin ve çalışma saatleri '+anchor,()=>{
  const p=plan(anchor);
  assert.equal(new Set(p.rows.map(r=>r.reg)).size,60);
  const leaves=p.rows.filter(r=>r.leave_day);
  assert.deepEqual(['APPROVED','PENDING','REJECTED'].map(s=>leaves.filter(r=>r.decision===s).length),[6,4,2]);
  let total=0;
  for(const r of p.rows){
   if(r.leave_day){
    assert.ok(r.leave_day>anchor && r.leave_day<=p.end);
    assert.ok(!HOLIDAYS.some(h=>h.date===r.leave_day));
    assert.ok(![0,6].includes(new Date(r.leave_day).getUTCDay()));
   }
   let prev=-100;
   for(let w=0;w<6;w++){
    let hours=0;
    for(let k=0;k<5;k++){
     const d=w*7+r.offset_day+k;
     const day=new Date(Date.parse(p.start)+86400000*d).toISOString().slice(0,10);
     if(day===r.leave_day&&r.decision!=='REJECTED') continue;
     const start=d*24+7+6*((w+r.slot)%2);
     assert.ok(start-prev>=11);
     prev=start+8;
     total++;hours+=8;
    }
    assert.ok(hours<=40);
   }
  }
  assert.equal(total,1790);
 });
}
test('Uygulama açık onay ister',()=>{
 const args=['apply','--confirm-1790-shifts-12-leaves'];
 assert.throws(()=>mode(args,{}));
 assert.throws(()=>mode(['apply'],{DEMO_SEED_ENABLED:'true'}));
 assert.equal(mode(args,{DEMO_SEED_ENABLED:'true'}),'apply');
});
test('Prova yalnız geçici hedefte ve geri alınır',()=>{
 assert.equal(sql(false,date).replace('wfm_rehearsal','mini_wfm').replace('ROLLBACK;','COMMIT;')
 .replace('SCHEDULE_REHEARSED','SCHEDULE_COMMITTED'),sql(true,date));
});
test('Dolu tablolar ve tekrar engeli yazma öncesinde',()=>{
 const guard=sql(false,date).split('INSERT INTO')[0];
 for(const t of ['workforce.shift','workforce.leave_request','workforce.audit_log'])
   assert.ok(guard.includes('EXISTS (SELECT FROM '+t));
});
test('Kapsam vardiya ve izinle sınırlı',()=>{
 const s=sql(true,date);
 assert.doesNotMatch(s,/\b(DELETE|UPDATE|ALTER|TRUNCATE)\b/i);
 assert.deepEqual([...s.matchAll(/INSERT INTO workforce\.(\w+)/g)].map(m=>m[1]),['leave_request','shift']);
});
