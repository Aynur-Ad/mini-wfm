// Copy only UUID files. Keep the source and never replace a different file.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const cwd = fileURLToPath(new URL("../", import.meta.url));
const folder =
  process.argv[2] || join(cwd, "workforce-service/uploads/work-orders");
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const write = `
const fs = require('node:fs');
const dest = '/data/attachments/' + process.argv[1];
const data = fs.readFileSync(0);
const tmp = dest + '.' + require('node:crypto').randomUUID() + '.tmp';
try {
  fs.writeFileSync(tmp,data,{flag:'wx',mode:0o600});
  try {
    fs.linkSync(tmp,dest);
    console.log('copied');
  } catch(e) {
    if (e.code !== 'EEXIST') throw e;
    if (!fs.readFileSync(dest).equals(data)) throw Error('Dosya içeriği farklı, üzerine yazılmadı');
    console.log('same');
  }
} finally {
  fs.rmSync(tmp,{force:true});
}`;
let copied = 0,
  same = 0;
for (const entry of readdirSync(folder, { withFileTypes: true })) {
  if (!entry.isFile() || !uuid.test(entry.name)) continue;
  const result = execFileSync(
    "docker",
    [
      "compose",
      "--profile",
      "full",
      "exec",
      "-T",
      "workforce-service",
      "node",
      "-e",
      write,
      entry.name,
    ],
    { cwd, input: readFileSync(join(folder, entry.name)), encoding: "utf8" },
  ).trim();
  if (result === "copied") copied++;
  else if (result === "same") same++;
  else throw Error("Kopyalama sonucu doğrulanamadı");
}
console.log("Kopyalanan", copied, "Zaten aynı olan", same);
