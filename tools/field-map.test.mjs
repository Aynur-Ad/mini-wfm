import test from 'node:test';
import assert from 'node:assert/strict';
import {sql,zones,mode,local} from './field-map.mjs';
import {areas} from './field-orders.mjs';
function inside(z,x,y){
 const ring=z.shape.coordinates[0];
 return ring.slice(1).every(([c,d],i)=>{
  const [a,b]=ring[i];
  return (c-a)*(y-b)>(d-b)*(x-a);
 });
}
test('12 kapalı bölge, 60 tekil sicil',()=>{
 assert.equal(zones.length,12);
 assert.equal(new Set(zones.flatMap(z=>z.points.map(p=>p.reg))).size,60);
 for(const z of zones)assert.deepEqual(z.shape.coordinates[0][0],z.shape.coordinates[0].at(-1));
});
test('Her personel kendi bölgesinde',()=>{
 for(const z of zones)for(const p of z.points)assert.ok(inside(z,p.x,p.y));
});
test('500 iş noktası tek bir doğru bölgeye düşer',()=>{
 for(let n=0;n<500;n++){
  const i=n%12,{lat,lng}=areas[i],scale=0.35+Math.floor(n/12)/65;
  const matches=zones.filter(z=>inside(z,lng+0.0034*Math.cos(n*2.4)*scale,lat+0.0025*Math.sin(n*2.4)*scale));
  assert.deepEqual(matches,[zones[i]]);
 }
});
test('Yetkisiz ve uzak bağlantılar reddedilir',()=>{
 assert.throws(()=>local('tcp://remote:2375'));
 for(const args of [['refresh'],['apply','--confirm-12-zones-60-points']])assert.throws(()=>mode(args,{}));
 assert.throws(()=>mode(['apply'],{DEMO_SEED_ENABLED:'true'}));
});
test('İki modda da prova geri alınır',()=>{
 for(const v of [false,true])assert.equal(sql(false,v).replace('wfm_rehearsal','mini_wfm').replace('ROLLBACK;','COMMIT;').replace('MAP_REHEARSED','MAP_COMMITTED'),sql(true,v));
});
test('Mevcut kayıtlar korunur',()=>{
 assert.doesNotMatch(sql(),/\b(UPDATE|DELETE|TRUNCATE)\b/i);
 assert.match(sql(),/IF EXISTS \(SELECT FROM workforce.team_zone\) OR EXISTS \(SELECT FROM workforce.workforce_user_location\)/);
});
test('Yenileme sadece aynı noktadaki vardiyalı personelin zamanını değiştirir',()=>{
 const s=sql(true,true);
 assert.doesNotMatch(s,/INSERT INTO|SET location=/);
 assert.match(s,/p.stamp=now\(\) AND p.stamp>l.recorded_at/);
 assert.match(s,/ST_Equals\(l.location::geometry,p.pt::geometry\)/);
 assert.match(s,/l.status='APPROVED'/);
});
