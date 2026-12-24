import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {script,compare,local} from './field-check.mjs';
function example(){
 const from='2026-12-24T00:00:00+03:00';
 const days=Array.from({length:7},(_,i)=>({date:String(i),opened:0,completed:0}));
 return {now:from,from,to:'2026-12-31T00:00:00+03:00',days,
 dash:{openWorkOrders:2,overdueWorkOrders:0,urgentOpenWorkOrders:0,unassignedOpenWorkOrders:1,completedToday:0,pendingLeaves:0,onLeaveToday:0,staffOnShiftToday:{count:1,totalActive:1},last7Days:structuredClone(days),byTeam:[{teamId:1,openWorkOrders:1,overdueWorkOrders:0}]},
 teams:[{teamId:1,activeMemberCount:1,workOrderCounts:{OPEN:0,ASSIGNED:1,COMPLETED:0,CANCELLED:0,IN_PROGRESS:0},totalShiftHours:2,overdueWorkOrderCount:0}],
 analysis:[{count:2,completedCount:0,timedCount:0}],
 orders:[{status:'OPEN',team_id:null,due_at:from},{status:'ASSIGNED',team_id:1,due_at:from}],
 people:[{team_id:1,is_active:true}],shifts:[{team_id:1,start_at:'2026-12-23T22:00:00+03:00',end_at:'2026-12-24T02:00:00+03:00'}],
 stats:{teams:1,activeTeams:1,pending:0,leaveToday:0,onShift:1,badHistory:0,badCatalog:0,conflicts:0,outside:0,stockDiff:0}};
}
test('Salt okunur işlem ve geri alma',()=>{
 assert.match(script,/REPEATABLE READ READ ONLY/);
 assert.match(script,/ROLLBACK/);
 assert.doesNotMatch(script,/\b(INSERT|UPDATE|DELETE|DROP|COMMIT|TRUNCATE)\b/i);
 execFileSync(process.execPath,['--input-type=module','--check'],{input:script});
});
test('Uzak Docker reddedilir',()=>assert.throws(()=>local('tcp://remote:2375')));
test('Atamasız iş ve aralık sınırındaki vardiya',()=>assert.ok(compare(example()).every(r=>r.pass)));
for(const [label,change] of [
 ['Ekip saati',d=>d.teams[0].totalShiftHours++],
 ['Haftalık grafik',d=>d.dash.last7Days[0].opened++],
 ['Stok',d=>d.stats.stockDiff++],
 ['İzin',d=>d.stats.conflicts++],
 ['Arıza',d=>d.analysis[0].count++],
 ['Atanmayan',d=>d.dash.unassignedOpenWorkOrders++]
])test(label+' farkı',()=>{const d=example();change(d);assert.ok(compare(d).some(r=>!r.pass));});
