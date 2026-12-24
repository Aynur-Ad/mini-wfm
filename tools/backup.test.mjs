// No Docker daemon, real database or user backup directory is accessed.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, writeFileSync, rmSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const tool = fileURLToPath(new URL("./backup.mjs", import.meta.url));
const attachment = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
function setup(t) {
  const home = mkdtempSync(join(tmpdir(), "wfm-test-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const base = join(home, "WFM-Backups");
  const stub = join(home, "stub.mjs");
  writeFileSync(stub, `
    import cp from 'node:child_process';
    import os from 'node:os';
    import { syncBuiltinESMExports } from 'node:module';
    import fs from 'node:fs';
    import assert from 'node:assert/strict';
    os.homedir=()=>${JSON.stringify(home)};
    const mode=process.env.WFM_CASE;
    const data={revision:12,counts:{},catalog:{},files:{'${attachment}':4}};
    for(const key of 'reason_code cause_code root_cause_code solution_code catalog_filter catalog_metadata'.split(' ')){
      data.catalog[key]='a'.repeat(64);data.counts[key]=1;
    }
    for(const key of 'work_order workforce_user team shift account work_order_comment work_order_material stock_movement work_order_attachment'.split(' ')) data.counts[key]=1;
    if(mode==='empty'){data.files={};data.counts.work_order_attachment=0;}
    cp.execFileSync=(cmd,args,opt)=>{
      assert.equal(cmd,'docker');
      if(args[0]==='compose')return 'b'.repeat(64);
      if(args[0]==='inspect')return 'sha256:'+'a'.repeat(64);
      if(args[0]==='exec'){
        if(args[2]==='psql'){
          assert.ok(args.at(-1).includes('READ ONLY'));
          return JSON.stringify(data);
        }
        assert.ok(args[2]==='pg_dump'||args[2]==='node');
        fs.writeFileSync(opt.stdio[1],Buffer.from([0,255,13,10]));
        return null;
      }
      assert.equal(args[0],'run');
      for(const flag of ['--network=none','--rm','--pull=never'])assert.ok(args.includes(flag));
      assert.ok(!args.some(a=>a.startsWith('--mount')||a.startsWith('-v')||a.startsWith('--volume')));
      assert.ok(args.includes('sh') && args.some(a=>a.includes('pg_restore --exit-on-error')));
      assert.deepEqual(fs.readFileSync(opt.stdio[0]),Buffer.from([0,255,13,10]));
      if(mode==='failure')throw Error('restore failed');
      if(mode==='catalog')data.catalog.reason_code='b'.repeat(64);
      if(mode==='count')data.counts.work_order++;
      return JSON.stringify(data);
    };
    syncBuiltinESMExports();
  `);
  const run = (mode, ...args) => spawnSync(process.execPath,
    ["--import", pathToFileURL(stub).href, tool, ...args],
    { encoding:"utf8", env:{ ...process.env, WFM_CASE:mode } });
  return { run, base };
}
for (const mode of ["normal", "empty"]) {
  test("Yedek ve tekrar doğrulama: " + mode, (t) => {
    const {run,base} = setup(t);
    const result = run(mode,"create");
    assert.equal(result.status,0,result.stderr);
    const [name]=readdirSync(base);
    assert.match(name,/^verified-/);
    assert.equal(run(mode,"verify",name).status,0);
    if(mode==="normal") unlinkSync(join(base,name,"attachments",attachment));
    else writeFileSync(join(base,name,"database.dump"),"değişti");
    assert.equal(run(mode,"verify",name).status,1);
  });
}
for(const mode of ["failure","catalog","count"]){
  test("Doğrulanmamış yedek ayrı kalır: "+mode,(t)=>{
    const {run,base}=setup(t);
    assert.equal(run(mode,"create").status,1);
    assert.match(readdirSync(base)[0],/^partial-/);
  });
}
test("Harici klasör ve canlı geri yükleme komutları reddedilir",(t)=>{
  const {run}=setup(t);
  assert.equal(run("normal","verify","../other").status,1);
  assert.equal(run("normal","restore").status,1);
});
