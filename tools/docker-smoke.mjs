// Run from the repository root. Never accept a caller-supplied project name.
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { strict as assert } from "node:assert";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const project = "mwfm-check-" + randomUUID();
const baseArgs = [
  "compose",
  "-p",
  project,
  "-f",
  "docker-compose.yaml",
  "--profile",
  "full",
];
function compose(args, ...cmd) {
  // Windows BuildKit needs console handles during up. Only capture data commands.
  const start = cmd[0] === "up";
  const output = execFileSync("docker", [...args, ...cmd], {
    cwd: fileURLToPath(new URL("../", import.meta.url)),
    encoding: "utf8",
    stdio: start ? "inherit" : ["ignore", "pipe", "inherit"],
    env: start
      ? { ...process.env, COMPOSE_PROGRESS: "plain", BUILDKIT_PROGRESS: "plain" }
      : process.env,
    maxBuffer: 8_000_000,
  });
  return output?.trim() ?? "";
}
const smokeArgs = [...baseArgs, "-f", "tools/compose-smoke.yaml"];
const run = (...cmd) => compose(smokeArgs, ...cmd);
const exec = (service, ...cmd) => run("exec", "-T", service, ...cmd);
const workforce = (...cmd) => exec("workforce-service", ...cmd);
const sql = (query) =>
  exec(
    "postgres",
    "psql",
    "-U",
    "postgres",
    "-d",
    "mini_wfm",
    "-At",
    "-v",
    "ON_ERROR_STOP=1",
    "-c",
    query,
  );
const graphCount = () =>
  Number(
    exec(
      "neo4j",
      "cypher-shell",
      "-u",
      "neo4j",
      "-p",
      "local_graph_password",
      "--format",
      "plain",
      "MATCH (m:Material) RETURN count(m) AS total",
    )
      .split(/\r?\n/)
      .at(-1),
  );
const up = (...opts) =>
  run("up", "-d", "--wait", "--wait-timeout", "300", ...opts);
const checkApi = (redis, bomStatus, kit) =>
  workforce(
    "node",
    "--input-type=module",
    "-e",
    `
  import assert from 'node:assert/strict';
  const url = 'http://web:8080/api';
  const request = (path, options) => fetch(url+path, {signal:AbortSignal.timeout(20000), ...options});
  const health = await (await request('/health')).json();
  assert.equal(health.status,'ok');
  assert.equal(health.redis,'${redis}');
  const login = await request('/auth/login', {method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({username:process.env.INITIAL_ADMIN_USERNAME || 'admin',password:process.env.INITIAL_ADMIN_PASSWORD})});
  assert.equal(login.status,200);
  const {accessToken} = await login.json();
  const headers = {Authorization:'Bearer '+accessToken};
  for (const path of ['/teams','/dashboard/summary']) {
    const response = await request(path,{headers});
    assert.equal(response.status,200,path);
    await response.json();
  }
  const bom = await request('/materials/${kit}/bom',{headers});
  assert.equal(bom.status,${bomStatus});
`,
  );
console.log("Geçici proje", project);
// The smoke override removes ports, so check the development file first.
const local = JSON.parse(compose(baseArgs, "config", "--format", "json"));
for (const [name, service] of Object.entries(local.services)) {
  for (const port of service.ports || []) {
    assert.equal(
      port.host_ip,
      "127.0.0.1",
      `${name} port ${port.published} must bind to localhost`,
    );
  }
}
const config = JSON.parse(run("config", "--format", "json"));
assert.equal(config.name, project);
assert.equal(Object.keys(config.services).length, 9);
for (const service of Object.values(config.services)) {
  assert.ok(!service.ports?.length && !service.container_name);
  for (const volume of service.volumes || []) {
    assert.equal(volume.type, "volume");
    assert.ok(config.volumes[volume.source]);
  }
}
for (const v of Object.values(config.volumes)) {
  assert.ok(!v.external && v.name.startsWith(project + "_"));
}
assert.equal(run("ps", "-aq"), "");
try {
  up("--build");
  assert.ok(sql("SELECT postgis_version()"));
  assert.equal(
    sql(
      "SELECT to_regclass('notification.notification') IS NOT NULL AND to_regclass('workforce.notification_outbox') IS NOT NULL",
    ),
    "t",
  );
  assert.match(
    exec("web", "wget", "-qO-", "http://127.0.0.1:8080/login"),
    /id="root"/,
  );
  console.log("Kurulum, web ve migration kontrolleri geçti.");
  workforce("pnpm", "seed:demo", "--count", "20");
  workforce("pnpm", "seed:staff", "--count", "5", "--weeks", "1");
  assert.equal(
    sql("SELECT count(*) FROM workforce.work_order WHERE code LIKE 'D47-%'"),
    "20",
  );
  const kit = sql("SELECT id FROM workforce.material WHERE code='KIT-FBR'");
  assert.match(kit, /^\d+$/);
  const rebuild = () => exec("graph-service", "pnpm", "graph:rebuild");
  rebuild();
  const count = graphCount();
  assert.ok(count >= 6);
  checkApi("up", 200, kit);
  workforce(
    "node",
    "-e",
    "require('fs').writeFileSync('/data/attachments/check','ok')",
  );
  run("down"); // Preserve this test project's volumes during the restart.
  up();
  assert.equal(graphCount(), count);
  assert.equal(workforce("cat", "/data/attachments/check"), "ok");
  assert.equal(
    sql("SELECT count(*) FROM workforce.work_order WHERE code LIKE 'D47-%'"),
    "20",
  );
  console.log(
    "PostgreSQL, ek dosya ve graf verileri yeniden başlatma sonrasında korundu.",
  );
  // The generated project has no external volumes. Only its demo graph is cleared.
  assert.equal(config.volumes.neo4j_data.name, project + "_neo4j_data");
  exec(
    "neo4j",
    "cypher-shell",
    "-u",
    "neo4j",
    "-p",
    "local_graph_password",
    "MATCH (n) DETACH DELETE n",
  );
  assert.equal(graphCount(), 0);
  rebuild();
  assert.equal(graphCount(), count);
  console.log("Boş graf PostgreSQL verisinden yeniden oluşturuldu.");
  run("stop", "redis", "neo4j");
  checkApi("down", 503, kit);
  up();
  for (let i = 0; i < 30; i++) {
    if (
      JSON.parse(
        exec("web", "wget", "-qO-", "http://127.0.0.1:8080/api/health"),
      ).redis === "up"
    )
      break;
    await sleep(1000);
  }
  rebuild();
  checkApi("up", 200, kit);
  console.log("Kesinti ve geri dönüş kontrolleri geçti.");
} finally {
  run("down", "--volumes");
}
