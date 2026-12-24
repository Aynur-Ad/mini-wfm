import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {items,sql,local,mode,syncScript} from './field-inventory.mjs';
test('40 tekil malzeme, eski kodlar korunur',()=>{
 assert.equal(new Set(items.map(i=>i.code)).size,40);
 assert.equal(new Set(items.map(i=>i.name)).size,40);
 for(const m of items)assert.doesNotMatch(m.code,/^(KNK-|EK-|FBR-|KIT-|DEMO)/);
});
test('Depo dağılımı ve birim hassasiyeti',()=>{
 assert.deepEqual(['central','kadikoy','besiktas','vehicle'].map(k=>items.filter(i=>i[k]>0).length),[40,40,40,10]);
 for(const m of items){
  assert.ok(['METER','PIECE','KG'].includes(m.unit));
  for(const n of [m.central,m.kadikoy,m.besiktas,m.vehicle])
    assert.ok(n>=0 && Number.isInteger(n*(m.unit==='PIECE'?1:100)));
 }
});
test('Yerel Docker ve geçici izin',()=>{
 assert.throws(()=>local('tcp://remote:2375'));
 const args=['apply','--confirm-40-materials-130-entries'];
 assert.throws(()=>mode(args,{}));
 assert.throws(()=>mode(['sync'],{}));
 assert.equal(mode(args,{DEMO_SEED_ENABLED:'true'}),'apply');
});
test('Yalnızca yeni satır eklenir',()=>{
 assert.doesNotMatch(sql(),/\b(UPDATE|DELETE|DROP TABLE|TRUNCATE|ALTER)\b/i);
 assert.deepEqual([...sql().matchAll(/INSERT INTO workforce\.(\w+)/g)].map(r=>r[1]),['material','stock','stock_movement']);
});
test('Prova ayrı hedefte geri alınır',()=>{
 assert.equal(sql().replace('wfm_rehearsal','mini_wfm').replace('ROLLBACK;','COMMIT;').replace('INVENTORY_REHEARSED','INVENTORY_COMMITTED'),sql(true));
});
test('Depo ve tekrar kontrolleri yazmadan önce',()=>{
 const guard=sql().split('INSERT INTO')[0];
 for(const key of ['team_id=16','ARAC-1','MERKEZ','BOLGE-K','BOLGE-B','m.code=p.code','workforce.material)<>6'])
   assert.ok(guard.includes(key));
});
test('Stok ve hareket eşleşmeden onay verilmez',()=>{
 assert.match(sql(true),/h.quantity=e.qty AND s.quantity=e.qty\)<>130[\s\S]+COMMIT;/);
});
test('Graf aktarımı yalnızca mevcut veriyi yayınlar',()=>{
 assert.doesNotMatch(syncScript(),/\b(DELETE|UPDATE|INSERT|TRUNCATE|rebuild)\b/i);
 execFileSync(process.execPath,['--input-type=module','--check'],{input:syncScript()});
});
