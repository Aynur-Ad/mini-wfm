import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { summarize, sql } from "./cleanup-preview.mjs";

const header="source|mini_wfm|on";
const totals="protected|12|9|33|97|97|98|4|80|0|2|4|10|1";
const read=(...lines)=>summarize([header,...lines,totals].join("\n"));
const order=(overrides={})=>["order",...Object.values({
  id:1,team:4,prefix:1,match:1,history:1,version:1,mv:1,
  comments:0,materials:0,files:0,stock:0,notifications:0,edits:0,locations:0,...overrides,
})].join("|");

test("SQL salt okunur işlemle sınırlıdır",()=>{
  assert.match(sql,/^BEGIN .*READ ONLY;/);
  assert.match(sql,/ROLLBACK;\s*$/);
  assert.doesNotMatch(sql.replace(/'(?:''|[^'])*'/g, "''"),/\b(DELETE|UPDATE|INSERT|COPY|TRUNCATE|DROP|ALTER|CREATE|CALL|COMMIT)\b/i);
});
test("Tek başına önek yeterli değildir",()=>{
  assert.equal(read(order({match:0})).orders[0].group,"Koru");
  assert.equal(read(order()).orders[0].group,"Aday");
});
test("Ek ve stok bağlantısı önceliklidir",()=>{
  for(const key of ["files","stock"])
    assert.equal(read(order({[key]:1,comments:1})).orders[0].group,"Engelli");
});
test("Değişiklikler ve bağımlılıklar incelemeye ayrılır",()=>{
  for(const key of ["comments","materials","history","mv","version","notifications"])
    assert.equal(read(order({[key]:2})).orders[0].group,"İncele");
});
test("Vardiya notu tek başına yeterli olmaz ve ekip sayıları ayrılır",()=>{
  const r=read(order(),"person|1|4|1|21|20|1|0","person|2|4|0|2|2|0|0","team|4|5|1");
  assert.equal(r.people[0].other,1);
  assert.equal(r.people[1].demo,0);
  assert.equal(r.teams[0].demoSicil,1);
  assert.equal(r.teams[0].personel,2);
  assert.equal(r.teams[0].araçDeposu,1);
  assert.equal(r.catalog.sürüm,12);
});
test("Stok hareketleri bağlı, bağımsız ve korunan olarak ayrılır",()=>{
  const r=read(order({stock:1}),order({id:2,match:0}),"stock|1|1","stock|2|0","stock|3|2");
  assert.deepEqual(r.stock.map(s=>s.bağlantı),["Demo eşleşmesi","İş emri yok","Koru"]);
});
test("Geçersiz kaynak ve eksik rapor reddedilir",()=>{
  assert.throws(()=>summarize(header));
  assert.throws(()=>summarize("source|mini_wfm|off\n"+totals));
  assert.throws(()=>read("person|1"));
});
test("Onay ve silme seçenekleri çalıştırılmaz",()=>{
  const tool=fileURLToPath(new URL("./cleanup-preview.mjs",import.meta.url));
  const result=spawnSync(process.execPath,[tool,"--confirm"],{encoding:"utf8"});
  assert.equal(result.status,1);
  assert.match(result.stderr,/parametresiz/);
});

test("Konum geçmişi ile sürüm sayısı eşleşse bile iş incelemede kalır",()=>{
  const [o]=read(order({version:3,edits:2,locations:2})).orders;
  assert.equal(o.group,"İncele");
  assert.match(o.reason,/^Yalnız konum/);
});
test("Eksik denetim geçmişi ve sürüm farkı açıkça gösterilir",()=>{
  const r=read(order({version:2}),order({id:2,version:4,edits:1,locations:1}));
  assert.match(r.orders[0].reason,/kaydı yok/);
  assert.match(r.orders[1].reason,/eşleşmiyor/);
});
test("Konum dışı değişiklik varsa sürüm 1 olsa da aday sayılmaz",()=>{
  const [o]=read(order({edits:1})).orders;
  assert.equal(o.group,"İncele");
  assert.match(o.reason,/konum dışı/);
});
test("Birden çok riskte ilişki önce gelir, her iş yalnız bir kez sayılır",()=>{
  const r=read(order({history:2,materials:2}),order({id:2,history:3,version:3}));
  assert.match(r.orders[0].reason,/malzeme/);
  assert.match(r.orders[1].reason,/durum geçmişi/);
});
