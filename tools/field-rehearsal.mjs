import { ok } from 'node:assert/strict';

// Only a disposable, network-isolated database receives the rehearsal SQL.
const script = `set -eu
umask 077
d=$(mktemp -d)
cat > "$d/archive"
initdb -D "$d/db" --no-locale -E UTF8 -U postgres --auth-local=trust --auth-host=reject >/dev/null
pg_ctl -D "$d/db" -l "$d/log" -o "-k $d -c listen_addresses='' " -w start >/dev/null
trap 'pg_ctl -D "$d/db" -m fast -w stop >/dev/null' EXIT
export PGHOST="$d" PGUSER=postgres
createdb wfm_rehearsal
pg_restore --exit-on-error --no-owner --no-privileges -d wfm_rehearsal "$d/archive"
printf '%s' "$1" | psql -X -qAt -v ON_ERROR_STOP=1 -d wfm_rehearsal`;

export function rehearsalArgs(image,sql) {
  ok(typeof sql==='string' && sql.startsWith('BEGIN;') && sql.includes('ROLLBACK;')
    && !/^\s*COMMIT\s*;/im.test(sql),'Geri alınan SQL provası gerekli.');
  ok(/^sha256:[a-f0-9]{64}$/.test(image),"Geçersiz imaj kimliği.");
  return ["run","--rm","-i","--network=none","--pull=never","--user","postgres",
    "--entrypoint","sh",image,"-c",script,"rehearse",sql];
}
