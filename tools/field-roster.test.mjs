import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { teams, sql, mode, local, batch } from './field-roster.mjs';

const people=teams.flatMap(t=>t.members);
test('12 ilçe, 12 ekip ve 60 çalışan',()=>{
  assert.equal(teams.length,12);
  assert.equal(new Set(teams.map(t=>t.district)).size,12);
  assert.equal(people.length,60);
  assert.ok(teams.every(t=>t.members.length>=4 && t.members.length<=6 && t.description));
});
test('Adlar ve siciller tekil, telefonlar boş',()=>{
  assert.equal(new Set(people.map(p=>p.first_name+' '+p.last_name)).size,60);
  assert.equal(new Set(people.map(p=>p.registration_number)).size,60);
  for(const p of people){
    assert.match(p.registration_number,/^PR-[0-9]{5}$/);
    assert.ok(p.first_name && p.last_name && !p.phone);
  }
  assert.doesNotMatch(JSON.stringify(teams),/demo|mwfm|deneme|ekipera/i);
});
test('Önizleme Docker olmadan çalışır',()=>{
  const out=execFileSync(process.execPath,[fileURLToPath(new URL('./field-roster.mjs',import.meta.url)),'preview'],
    {encoding:'utf8',env:{...process.env,PATH:''}});
  assert.match(out,/12 ekip • 60 personel/);
});
test('Geçici izin ve açık onay birlikte gereklidir',()=>{
  const args=['apply','--confirm-12-teams-60-people'], env={DEMO_SEED_ENABLED:'true'};
  assert.equal(mode(args,env),'apply');
  assert.throws(()=>mode(args,{}));
  for(const a of [[],['apply'],['--reset'],[...args,'--reset'],['preview','apply']])
    assert.throws(()=>mode(a,env));
});
test('Uzak Docker reddedilir',()=>{
  local('npipe:////./pipe/dockerDesktopLinuxEngine');
  local('unix:///var/run/docker.sock');
  for(const host of ['ssh://remote','tcp://remote:2375',''])assert.throws(()=>local(host));
});
test('Prova aynı işlemi ayrı hedefte geri alır',()=>{
  assert.doesNotMatch(sql(),/COMMIT;|mini_wfm/);
  assert.equal(sql().replace('wfm_rehearsal','mini_wfm').replace('ROLLBACK;','COMMIT;')
    .replace('ROSTER_REHEARSED','ROSTER_COMMITTED'),sql(true));
});
test('Yazma kapsamı ekip ve personel ile sınırlıdır',()=>{
  assert.doesNotMatch(sql(),/\b(DELETE|TRUNCATE|ALTER|GRANT)\b/i);
  assert.deepEqual([...sql().matchAll(/(?:UPDATE|INSERT INTO) workforce\.(\w+)/g)].map(m=>m[1]),['team','team','workforce_user']);
  assert.match(sql(),/t.id=16 AND r.district='Kadıköy'/);
});
test('İkinci uygulama, yanlış başlangıç ve eksik denetim kontrol edilir',()=>{
  const s=sql(true);
  const steps=['LOCK TABLE','Saha Ekibi 1','EXISTS (SELECT FROM workforce.workforce_user',
    'correlation_id='+String.fromCharCode(39)+batch,'UPDATE workforce.team','INSERT INTO workforce.workforce_user',
    'transaction_id=txid_current()',')<>72','COMMIT;'];
  let i=-1;
  for(const needle of steps){const j=s.indexOf(needle);assert.ok(j>i,needle);i=j;}
});
