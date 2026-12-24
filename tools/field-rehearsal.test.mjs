import test from 'node:test';
import assert from 'node:assert/strict';
import {rehearsalArgs} from './field-rehearsal.mjs';
const image='sha256:'+'a'.repeat(64);
const scripts=['roster','orders','inventory','schedule','map'];
for(const name of scripts){
  test(name+' geçici ve ağdan yalıtılmış ortamı kullanır',async()=>{
    const {sql}=await import('./field-'+name+'.mjs');
    const rehearsal=sql(false);
    const args=rehearsalArgs(image,rehearsal);
    assert.deepEqual(args.slice(0,10),['run','--rm','-i','--network=none','--pull=never','--user','postgres','--entrypoint','sh',image]);
    assert.equal(args.length,14);
    assert.match(args[11],/createdb wfm_rehearsal/);
    assert.equal(args.at(-1),rehearsal);
    assert.throws(()=>rehearsalArgs(image,sql(true)));
  });
}
test('Değişken imaj etiketi reddedilir',()=>{
  assert.throws(()=>rehearsalArgs('postgres:latest','BEGIN;\nROLLBACK;'));
});
