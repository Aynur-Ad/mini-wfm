import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { areas, sql, mode, local } from './field-orders.mjs';

test('12 bölge ve 60 benzersiz sicil',()=>{
  assert.equal(new Set(areas.map(a=>a.district)).size,12);
  assert.equal(new Set(areas.flatMap(a=>a.staff)).size,60);
  for(const a of areas){
    assert.ok(a.name.startsWith(a.district) && a.causes.length>=4);
    for(const c of a.causes)assert.match(c,/^SBP-[0-9]{2}$/);
  }
});
test('500 ayrı nokta merkezlerden 300 metre içinde',()=>{
  const points=new Set();
  for(let n=0;n<500;n++){
    const a=areas[n%12], scale=0.35+Math.floor(n/12)/65;
    const x=0.0034*Math.cos(n*2.4)*scale,y=0.0025*Math.sin(n*2.4)*scale;
    assert.ok(Math.hypot(x*85000,y*112000)<300);
    points.add([(a.lng+x).toFixed(6),(a.lat+y).toFixed(6)].join(','));
  }
  assert.equal(points.size,500);
});
test('Durum sayıları ve beklenen geçmiş uzunluğu',()=>{
  const totals=[0,0,0,0,0];
  for(let n=0;n<500;n++){
    const cancelled=n%22===(10+Math.floor(n/22)*7)%22;
    totals[n<440?(cancelled?1:0):n<452?2:n<476?3:4]++;
  }
  assert.deepEqual(totals,[420,20,12,24,24]);
  assert.equal(totals.reduce((sum,m,i)=>sum+m*[4,2,3,2,1][i],0),1828);
});
test('Önizleme Docker olmadan çalışır',()=>{
  const output=execFileSync(process.execPath,[fileURLToPath(new URL('./field-orders.mjs',import.meta.url)),'preview'],
    {encoding:'utf8',env:{...process.env,PATH:''}});
  assert.match(output,/500 iş/);
});
test('Yerel bağlantı, izin ve açık onay',()=>{
  local('npipe:////./pipe/dockerDesktopLinuxEngine');
  assert.throws(()=>local('tcp://remote:2375'));
  const args=['apply','--confirm-500-orders'],env={DEMO_SEED_ENABLED:'true'};
  assert.equal(mode(args,env),'apply');
  assert.throws(()=>mode(args,{}));
  for(const a of [[],['apply'],['--reset'],[...args,'--reset']])assert.throws(()=>mode(a,env));
});
test('Prova geçici hedefte geri alınır',()=>{
  assert.doesNotMatch(sql(),/COMMIT;|mini_wfm/);
  assert.equal(sql().replace('wfm_rehearsal','mini_wfm').replace('ROLLBACK;','COMMIT;')
    .replace('ORDERS_REHEARSED','ORDERS_COMMITTED'),sql(true));
});
test('Kalıcı yazma iş ve geçmiş tablolarıyla sınırlı',()=>{
  assert.doesNotMatch(sql(),/\b(DELETE|TRUNCATE|ALTER|UPDATE|GRANT)\b/i);
  assert.deepEqual([...sql().matchAll(/INSERT INTO workforce\.(\w+)/g)].map(m=>m[1]),['work_order','work_order_status_history']);
});
test('İlk yazma öncesinde tekrar, kadro ve katalog engelleri',()=>{
  const guard=sql().split('nextval(')[0];
  for(const key of ['EXISTS (SELECT FROM workforce.work_order)','field-orders-v1','field-roster-v1',
   'u.registration_number=ANY(a.staff)','revision=12','f.is_active AND r.is_active AND c.is_active AND k.is_active AND s.is_active',
   'count(DISTINCT idx) FROM chains'])assert.ok(guard.includes(key),key);
});
test('Kapanışta çözüm, geçmiş ve denetim kontrolü',()=>{
  const check=sql(true).split('DO $check$')[1].split('COMMIT;')[0];
  for(const key of ['<>1828','c.solution=w.resolution_code','w.updated_at<>h.changed_at','txid_current()','<>420'])
    assert.ok(check.includes(key));
});
