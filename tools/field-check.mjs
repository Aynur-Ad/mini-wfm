import { ok } from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
const cwd=fileURLToPath(new URL('../',import.meta.url));
function run(cmd,args,options={}){
  try {
    return execFileSync(cmd,args,{cwd,encoding:'utf8',stdio:['ignore','pipe','inherit'],...options}).trim();
  } catch { throw Error(cmd+' işlemi başarısız. Üstteki hata mesajını kontrol edin.'); }
}
const docker=(...args)=>run('docker',args);
function service(name){
  const id=docker('compose','-f','docker-compose.yaml','--profile','full','ps','-q','--status','running',name);
  ok(/^[0-9a-f]{64}$/.test(id),name+' çalışıyor olmalı.');
  return id;
}
export function local(endpoint){
  ok(/^(unix:\/\/\/|npipe:\/\/\/\/\.\/pipe\/)/i.test(endpoint.replaceAll('\\','/')),'Yerel Docker gerekli.');
}
export function compare({dash,teams,analysis,orders,people,shifts,days,stats,now,from,to}){
 const rows=[];
 const check=(alan,actual,expected)=>rows.push({alan,actual,expected,pass:actual===expected});
 const active=orders.filter(o=>['OPEN','ASSIGNED','IN_PROGRESS'].includes(o.status));
 const overdue=o=>Date.parse(o.due_at)<Date.parse(now);
 check('Aktif işler',dash.openWorkOrders,active.length);
 check('Geciken',dash.overdueWorkOrders,active.filter(overdue).length);
 check('Acil',dash.urgentOpenWorkOrders,active.filter(o=>o.priority==='URGENT').length);
 check('Atanmayan',dash.unassignedOpenWorkOrders,active.filter(o=>o.team_id===null).length);
 check('Bugün tamamlanan',dash.completedToday,days.at(-1).completed);
 check('Bekleyen izin',dash.pendingLeaves,stats.pending);
 check('Bugün izinli',dash.onLeaveToday,stats.leaveToday);
 check('Bugün vardiyalı',dash.staffOnShiftToday.count,stats.onShift);
 check('Aktif personel',dash.staffOnShiftToday.totalActive,people.filter(p=>p.is_active).length);
 check('Son 7 gün',days.filter((d,i)=>['date','opened','completed'].every(k=>dash.last7Days[i]?.[k]===d[k])).length,7);
 const completed=orders.filter(o=>o.status==='COMPLETED').length;
 for(const [key,label,n] of [['count','Arıza raporu toplamı',orders.length],['completedCount','Kapanan',completed],['timedCount','Süresi hesaplanan',completed]])
   check(label,analysis.reduce((s,r)=>s+r[key],0),n);
 check('Rapor ekip sayısı',teams.length,stats.teams);
 check('Dashboard ekip sayısı',dash.byTeam.length,stats.activeTeams);
 let errors=0;
 for(const t of teams){
   const id=t.teamId, members=people.filter(p=>p.team_id===id);
   const group=orders.filter(o=>o.team_id===id), current=active.filter(o=>o.team_id===id);
   const d=dash.byTeam.find(x=>x.teamId===id);
   const hours=shifts.filter(s=>s.team_id===id).reduce((sum,s)=>sum+Math.max(0,
     Math.min(Date.parse(to),Date.parse(s.end_at))-Math.max(Date.parse(from),Date.parse(s.start_at))),0)/3600000;
   const late=current.filter(overdue).length;
   if(t.activeMemberCount!==members.filter(p=>p.is_active).length ||
      !['OPEN','ASSIGNED','IN_PROGRESS','COMPLETED','CANCELLED'].every(k=>t.workOrderCounts[k]===group.filter(o=>o.status===k).length) ||
      Math.abs(t.totalShiftHours-hours)>0.00001 || t.overdueWorkOrderCount!==late ||
      (d&&(d.openWorkOrders!==current.length||d.overdueWorkOrders!==late))){
      errors++;check('Ekip '+id+' raporu',0,1);
   }
 }
 check('Ekip raporu farkı',errors,0);
 for(const [k,label] of Object.entries({badHistory:'Geçmiş uyuşmazlığı',badCatalog:'Eksik arıza zinciri',
   conflicts:'İzin çakışması',outside:'Bölge dışı personel',stockDiff:'Stok farkı'}))check(label,stats[k],0);
 return rows;
}
export const script=`
import 'reflect-metadata';
import {DataSource} from 'typeorm';
import {DashboardService,turkeyDay} from './dist/dashboard/dashboard.service.js';
import {ReportsService} from './dist/reports/reports.service.js';
import {FailureAnalysisService} from './dist/reports/failure-analysis.service.js';
const e=process.env;
if(e.APP_ENV!=='development'||e.DB_NAME!=='mini_wfm'||e.DB_HOST!=='postgres'||e.DB_PORT!=='5432')throw Error('Yerel geliştirme ortamı gerekli');
const db=new DataSource({type:'postgres',host:e.DB_HOST,port:5432,username:e.DB_USER,password:e.DB_PASSWORD,database:e.DB_NAME,
 extra:{options:'-c default_transaction_read_only=on'}});
await db.initialize();
const runner=db.createQueryRunner();
const query=(s,p)=>runner.query(s,p);
try{
 await query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
 await query("SET LOCAL statement_timeout='30s'");
 await query("SET LOCAL TIME ZONE 'Europe/Istanbul'");
 const now=new Date(),day=turkeyDay(now);
 const from=day+'T00:00:00+03:00',to=new Date(Date.parse(from)+7*86400000).toISOString();
 const dash=await new DashboardService({transaction:(_,cb)=>cb({query})}).buildSummary(now);
 const teams=await new ReportsService({query:(s,p)=>query(s,[p[0],p[1],now])}).teamSummary({from,to});
 const analysis=await new FailureAnalysisService({query}).analyze();
 const orders=await query('SELECT team_id,status,priority,due_at FROM workforce.work_order');
 const people=await query('SELECT team_id,is_active FROM workforce.workforce_user');
 const shifts=await query('SELECT u.team_id,s.start_at,s.end_at FROM workforce.shift s JOIN workforce.workforce_user u ON u.id=s.workforce_user_id');
 const days=await query(\`SELECT to_char($1::date-i,'YYYY-MM-DD') AS date,
  (SELECT count(*)::int FROM workforce.work_order WHERE created_at::date=$1::date-i) opened,
  (SELECT count(DISTINCT work_order_id)::int FROM workforce.work_order_status_history WHERE changed_at::date=$1::date-i AND to_status='COMPLETED') completed
  FROM generate_series(0,6) g(i) ORDER BY i DESC\`,[day]);
 const [stats]=await query(\`SELECT
 (SELECT count(*)::int FROM workforce.team) teams,
 (SELECT count(*)::int FROM workforce.team WHERE is_active) "activeTeams",
 (SELECT count(*)::int FROM workforce.team_zone) zones,
 (SELECT count(*)::int FROM workforce.workforce_user_location) points,
 (SELECT count(*)::int FROM workforce.material) materials,
 (SELECT count(*)::int FROM workforce.leave_request) leaves,
 (SELECT count(*)::int FROM workforce.leave_request WHERE status='PENDING') pending,
 (SELECT count(DISTINCT workforce_user_id)::int FROM workforce.leave_request WHERE status='APPROVED' AND $1::date BETWEEN start_date AND end_date) "leaveToday",
 (SELECT count(DISTINCT u.id)::int FROM workforce.workforce_user u JOIN workforce.shift s ON u.id=s.workforce_user_id WHERE u.is_active AND $1::date BETWEEN s.start_at::date AND (s.end_at-interval '1 microsecond')::date) "onShift",
 (SELECT count(*)::int FROM workforce.work_order w LEFT JOIN LATERAL
 (SELECT to_status,team_id FROM workforce.work_order_status_history WHERE work_order_id=w.id ORDER BY changed_at DESC,id DESC LIMIT 1) h ON true
 WHERE h.to_status IS DISTINCT FROM w.status::text OR h.team_id IS DISTINCT FROM w.team_id) "badHistory",
 (SELECT count(*)::int FROM workforce.work_order w WHERE status='COMPLETED' AND NOT EXISTS
 (SELECT FROM workforce.catalog_filter f JOIN workforce.reason_code r ON r.id=f.reason_id
 JOIN workforce.cause_code c ON c.id=f.cause_id JOIN workforce.root_cause_code k ON k.id=f.root_cause_id
 JOIN workforce.solution_code s ON s.id=f.resolution_id WHERE r.code=w.reason_code AND c.code=w.cause_code AND k.code=w.root_cause_code AND s.code=w.resolution_code)) "badCatalog",
 (SELECT count(*)::int FROM workforce.shift s JOIN workforce.leave_request l USING(workforce_user_id)
 WHERE l.status='APPROVED' AND s.start_at::date<=l.end_date AND (s.end_at-interval '1 microsecond')::date>=l.start_date) conflicts,
 (SELECT count(*)::int FROM workforce.workforce_user u LEFT JOIN workforce.workforce_user_location l ON l.workforce_user_id=u.id
 LEFT JOIN workforce.team_zone z ON z.team_id=u.team_id WHERE ST_Covers(z.area,l.location) IS NOT TRUE) outside,
 (WITH moves AS (SELECT material_id,to_warehouse_id warehouse_id,quantity q FROM workforce.stock_movement WHERE to_warehouse_id IS NOT NULL
 UNION ALL SELECT material_id,from_warehouse_id,-quantity FROM workforce.stock_movement WHERE from_warehouse_id IS NOT NULL),
 net AS (SELECT warehouse_id,material_id,sum(q) q FROM moves GROUP BY warehouse_id,material_id)
 SELECT count(*)::int FROM net FULL JOIN workforce.stock s USING(warehouse_id,material_id) WHERE coalesce(q,0)<>coalesce(s.quantity,0)) "stockDiff"\`,[day]);
 const rows=(${compare.toString()})({dash,teams,analysis,orders,people,shifts,days,stats,now:now.toISOString(),from,to});
 console.log(JSON.stringify({rows,counts:{teams:stats.teams,people:people.length,orders:orders.length,shifts:shifts.length,leaves:stats.leaves,materials:stats.materials,zones:stats.zones,points:stats.points}}));
}finally{await query('ROLLBACK');await runner.release();await db.destroy();}
`;
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{
  ok(process.argv.length===2,'Seçenek kabul edilmez.');
  local(process.env.DOCKER_HOST||docker('context','inspect','--format','{{.Endpoints.docker.Host}}'));
  const output=run('docker',['exec','-i',service('workforce-service'),'node','--input-type=module','-'],
   {input:script,stdio:['pipe','pipe','inherit']});
  const {rows,counts}=JSON.parse(output.split(/\r?\n/).at(-1));
  console.table(rows);
  const expected={teams:12,people:60,orders:500,shifts:1790,leaves:12,materials:46,zones:12,points:60};
  const changes=Object.keys(expected).filter(k=>counts[k]!==expected[k]);
  console.table([counts]);
  if(changes.length)console.warn('Başlangıç verisinden farklı alanlar:',changes.join(', '));
  const errors=rows.filter(r=>!r.pass);
  console.log(errors.length?'Kontrol farkı: '+errors.length:'Rapor kontrolleri başarılı. Veri değiştirilmedi.');
  if(errors.length||changes.length)process.exitCode=1;
 }catch(e){console.error(e.message);process.exitCode=1;}
}
