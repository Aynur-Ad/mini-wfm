import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

// Only numeric identifiers, counts and flags leave PostgreSQL.
export const queries = [
  `SELECT 'order', w.id, w.team_id,
    CASE WHEN w.code LIKE 'D47-%' THEN 1 ELSE 0 END,
    CASE WHEN w.code ~ '^D47-[0-9]{4}-[0-9]{5,}$' AND h.seeded=1 THEN 1 ELSE 0 END,
    coalesce(h.n,0), w.version, w.material_version,
    coalesce(c.n,0), coalesce(m.n,0), coalesce(a.n,0), coalesce(s.n,0), coalesce(n.n,0),
    coalesce(logs.edits,0), coalesce(logs.location_only,0)
  FROM workforce.work_order w
  LEFT JOIN (
    SELECT entity_id,count(*) AS edits,
      sum(CASE WHEN changed_fields=ARRAY['location']::text[] THEN 1 ELSE 0 END) AS location_only
    FROM workforce.audit_log
    WHERE entity_type='work_order' AND action='UPDATE'
    GROUP BY entity_id
  ) logs ON logs.entity_id=w.id::text
  LEFT JOIN (
    SELECT x.work_order_id, count(*) AS n, max(CASE WHEN x.from_status IS NULL
      AND x.reason='MWFM-47 demo başlangıç durumu' AND x.changed_by_id=y.created_by_id
      THEN 1 ELSE 0 END) AS seeded
    FROM workforce.work_order_status_history x JOIN workforce.work_order y ON y.id=x.work_order_id
    GROUP BY x.work_order_id
  ) h ON h.work_order_id=w.id
  LEFT JOIN (SELECT work_order_id,count(*) n FROM workforce.work_order_comment GROUP BY work_order_id) c ON c.work_order_id=w.id
  LEFT JOIN (SELECT work_order_id,count(*) n FROM workforce.work_order_material GROUP BY work_order_id) m ON m.work_order_id=w.id
  LEFT JOIN (SELECT work_order_id,count(*) n FROM workforce.work_order_attachment GROUP BY work_order_id) a ON a.work_order_id=w.id
  LEFT JOIN (SELECT work_order_id,count(*) n FROM workforce.stock_movement GROUP BY work_order_id) s ON s.work_order_id=w.id
  LEFT JOIN (SELECT entity_id,count(*) n FROM notification.notification WHERE entity_type='WORK_ORDER' GROUP BY entity_id) n ON n.entity_id=w.id
  ORDER BY w.id`,
  `SELECT 'person', u.id, u.team_id,
    CASE WHEN u.registration_number ~ '^DEMO-P-[0-9]{5}$' THEN 1 ELSE 0 END,
    coalesce(s.n,0),coalesce(s.marked,0),coalesce(l.n,0),coalesce(n.n,0)
  FROM workforce.workforce_user u
  LEFT JOIN (SELECT workforce_user_id,count(*) n,
    sum(CASE WHEN note='[DEMO-PERSONEL-VARDIYA] Örnek çalışma planı' THEN 1 ELSE 0 END) marked
    FROM workforce.shift GROUP BY workforce_user_id) s ON s.workforce_user_id=u.id
  LEFT JOIN (SELECT workforce_user_id,count(*) n FROM workforce.leave_request GROUP BY workforce_user_id) l ON l.workforce_user_id=u.id
  LEFT JOIN (SELECT workforce_user_id,count(*) n FROM notification.notification GROUP BY workforce_user_id) n ON n.workforce_user_id=u.id
  ORDER BY u.id`,
  `SELECT 'team',t.id,
    (SELECT count(*) FROM workforce.work_order_status_history h WHERE h.team_id=t.id),
    (SELECT count(*) FROM workforce.warehouse w WHERE w.team_id=t.id)
  FROM workforce.team t ORDER BY t.id`,
  `SELECT 'stock',id,work_order_id FROM workforce.stock_movement ORDER BY id`,
  `SELECT 'protected', (SELECT revision FROM workforce.catalog_metadata WHERE id=1),
    (SELECT count(*) FROM workforce.reason_code), (SELECT count(*) FROM workforce.cause_code),
    (SELECT count(*) FROM workforce.root_cause_code), (SELECT count(*) FROM workforce.solution_code),
    (SELECT count(*) FROM workforce.catalog_filter), (SELECT count(*) FROM workforce.account),
    (SELECT count(*) FROM workforce.audit_log), (SELECT count(*) FROM workforce.notification_outbox),
    (SELECT count(*) FROM notification.notification), (SELECT count(*) FROM workforce.warehouse),
    (SELECT count(*) FROM workforce.material), (SELECT count(*) FROM workforce.stock)`,
];

export const sql = [
  "BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY",
  "SET LOCAL statement_timeout = '25s'",
  "SET LOCAL lock_timeout = '3s'",
  "SELECT 'source',current_database(),current_setting('transaction_read_only')",
  ...queries, "ROLLBACK",
].join(";\n") + ";\n";

export function summarize(text) {
  const [header,...lines] = text.trim().split(/\r?\n/);
  if (header !== "source|mini_wfm|on") throw Error("Yerel salt okunur bağlantı doğrulanamadı.");
  const groups = new Map([["order",14],["person",7],["team",3],["stock",2],["protected",13]]);
  const rows = {order:[],person:[],team:[],stock:[],protected:[]};
  for (const line of lines) {
    const [key,...fields] = line.split("|");
    if (groups.get(key)!==fields.length || fields.some(f=>!/^\d+$/.test(f) || !Number.isSafeInteger(Number(f))))
      throw Error("Beklenmeyen rapor satırı.");
    rows[key].push(fields.map(Number));
  }
  if (rows.protected.length!==1) throw Error("Katalog bilgisi okunamadı.");
  const orders = rows.order.map(([id,team,prefix,match,history,version,mv,comments,materials,files,stock,notifications,edits,locations])=>{
    const edited = history>1 || version>1 || mv>1;
    const group = !match ? "Koru" : files || stock ? "Engelli" :
      edited || edits || comments || materials || notifications ? "İncele" : "Aday";
    // Tek ana neden seçilir. Sayaçlar aynı işi iki kez saymaz.
    let reason;
    if (group === "İncele") {
      if (comments || materials || notifications) reason = "Yorum, malzeme veya bildirim";
      else if (history > 1) reason = "Ek durum geçmişi";
      else if (mv > 1) reason = "Malzeme sürümü değişmiş";
      else if (edits > locations) reason = "Denetimde konum dışı değişiklik";
      else if (edits && edits === version - 1) reason = "Yalnız konum kaydı, sürüm farkı eşit";
      else if (edits) reason = "Konum kaydı var, sürüm farkı eşleşmiyor";
      else reason = "Sürüm artmış, güncelleme kaydı yok";
    }
    return {id,team,prefix,match,history,edited,comments,materials,files,stock,notifications,group,reason};
  });
  const people = rows.person.map(([id,team,match,shifts,marked,leaves,notifications])=>{
    const demo = match ? marked : 0;
    return {id,team,match,demo,other:shifts-demo,leaves,notifications};
  });
  const byOrder = new Map(orders.map(o=>[o.id,o]));
  const stock = rows.stock.map(([id,order])=>({id,iş:order||"-",
    bağlantı: !order ? "İş emri yok" : byOrder.get(order)?.match ? "Demo eşleşmesi" : "Koru"}));
  const teams = rows.team.map(([id,history,warehouse])=>{
    const staff = people.filter(p=>p.team===id), tasks=orders.filter(o=>o.team===id);
    return {id,personel:staff.length,demoSicil:staff.filter(p=>p.match).length,
      iş:tasks.length,demoİş:tasks.filter(o=>o.match).length,geçmiş:history,araçDeposu:warehouse};
  });
  const [sürüm,neden,sebep,kökNeden,çözüm,zincir,hesap,denetim,bekleyenOlay,bildirim,depo,malzeme,stokSatırı]=rows.protected[0];
  return {orders,people,teams,stock,catalog:{sürüm,neden,sebep,kökNeden,çözüm,zincir},
    protected:{hesap,denetim,bekleyenOlay,bildirim,depo,malzeme,stokSatırı}};
}

function print(report) {
  const {orders,people,teams,stock,catalog}=report;
  const sum=(list,k)=>list.reduce((n,r)=>n+r[k],0);
  const show=(heading,items,limit=20)=>{
    console.log("\n"+heading+" ("+items.length+")");
    if(items.length) console.table(items.slice(0,limit));
    if(items.length>limit) console.log("İlk",limit,"satır gösterildi.");
  };
  console.log("mini_wfm • Salt okunur önizleme • Silinen kayıt 0");
  console.table(["Aday","İncele","Engelli","Koru"].map(grup=>{
    const list=orders.filter(o=>o.group===grup);
    return {grup,iş:list.length,geçmiş:sum(list,"history"),yorum:sum(list,"comments"),
      malzeme:sum(list,"materials"),ek:sum(list,"files"),stokHareketi:sum(list,"stock"),
      bildirim:sum(list,"notifications")};
  }));
  console.log("Toplam iş",orders.length,"• Demo eşleşmesi",sum(orders,"match"),
    "• Sadece önek eşleşti",orders.filter(o=>o.prefix&&!o.match).length);
  const reasons = new Map();
  for (const o of orders) {
    if (!o.reason) continue;
    const row = reasons.get(o.reason) ?? {neden:o.reason,adet:0,örnekler:[]};
    row.adet++;
    if (row.örnekler.length < 5) row.örnekler.push(o.id);
    reasons.set(o.reason,row);
  }
  show("İncele grubunun ana nedenleri", Array.from(reasons.values(),
    row=>({...row,örnekler:row.örnekler.join(", ")})));
  console.log("Her iş bir kez sayıldı. Konum değişikliği kaynağı tek başına kanıtlamaz.");
  show("Bağlantısı olan işler ve şüpheli D47 kodları",orders.filter(o=>
    o.comments||o.materials||o.files||o.stock||(o.prefix&&!o.match)).map(o=>({
      id:o.id,grup:o.group,yorum:o.comments,malzeme:o.materials,ek:o.files,stok:o.stock})));
  show("Stok hareketleri • tümü korunur",stock);
  console.log("Personel",people.length,"• Demo sicili",sum(people,"match"),
    "• Eşleşen vardiya",sum(people,"demo"),"• Diğer vardiya",sum(people,"other"));
  show("Ek inceleme gerektiren demo sicilleri",people.filter(p=>p.match&&(p.other||p.leaves||p.notifications))
    .map(p=>({id:p.id,ekip:p.team||"-",diğerVardiya:p.other,izin:p.leaves,bildirim:p.notifications})));
  show("Ekipler • tümü korunur",teams,50);
  show("Korunan katalog",[catalog]);
  show("Kapsam dışı kayıtlar",[report.protected]);
  if(report.protected.bekleyenOlay) console.log("Bekleyen bildirim olaylarını ayrıca inceleyin.");
  console.log("Adaylar otomatik silme onayı taşımaz. Hiçbir kayıt değiştirilmedi.");
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  try {
    if(process.argv.length!==2) throw Error("Yalnızca parametresiz önizleme destekleniyor.");
    const result=execFileSync("docker",["compose","-f","docker-compose.yaml","exec","-T","postgres",
      "psql","-X","-qAt","-F","|","-P","null=0","-v","ON_ERROR_STOP=1","-U","postgres","-d","mini_wfm"],
      {cwd:fileURLToPath(new URL("../",import.meta.url)),input:sql,encoding:"utf8",
        maxBuffer:32*1024*1024,stdio:["pipe","pipe","inherit"]});
    print(summarize(result));
  } catch(e) {
    console.error("Önizleme tamamlanamadı.",e.message);
    process.exitCode=1;
  }
}
