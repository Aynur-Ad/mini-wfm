import type { MigrationInterface, QueryRunner } from 'typeorm';
const tables: Record<string, string[]> = {
  work_order: [
    'id',
    'code',
    'title',
    'priority',
    'status',
    'team_id',
    'due_at',
    'created_by_id',
    'reason_code',
    'cause_code',
    'root_cause_code',
    'resolution_code',
    'fault_code_version',
  ],
  work_order_comment: ['id', 'work_order_id', 'author_id', 'body'],
  work_order_attachment: [
    'id',
    'work_order_id',
    'uploaded_by_id',
    'original_name',
    'mime_type',
    'size_bytes',
  ],
  team: ['id', 'name', 'is_active'],
  workforce_user: ['id', 'first_name', 'last_name', 'is_active', 'team_id'],
  shift: ['id', 'workforce_user_id', 'start_at', 'end_at'],
  leave_request: [
    'id',
    'workforce_user_id',
    'type',
    'start_date',
    'end_date',
    'workdays',
    'status',
    'created_by_id',
    'decided_by_id',
    'decided_at',
  ],
  account: ['id', 'username', 'role', 'is_active'],
  auth_session: ['session_id', 'account_id', 'expires_at'],
  team_zone: ['id', 'team_id'],
  reason_code: ['id', 'code', 'name', 'name_en', 'is_active', 'mapping_code'],
  cause_code: ['id', 'code', 'name', 'name_en', 'is_active', 'mapping_code'],
  root_cause_code: [
    'id',
    'code',
    'name',
    'name_en',
    'is_active',
    'mapping_code',
  ],
  solution_code: ['id', 'code', 'name', 'name_en', 'is_active', 'mapping_code'],
  catalog_filter: [
    'id',
    'reason_id',
    'cause_id',
    'root_cause_id',
    'resolution_id',
    'is_active',
  ],
};
export class CreateAuditLog1797240300000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(
      `CREATE TABLE workforce.audit_log(id bigserial PRIMARY KEY,entity_type varchar(64) NOT NULL,entity_id varchar(80) NOT NULL,action varchar(32) NOT NULL,actor_id integer,actor_name varchar(50),actor_role varchar(16),actor_source varchar(16) NOT NULL,database_user text NOT NULL DEFAULT session_user,correlation_id varchar(128),changed_fields text[] NOT NULL,before_data jsonb,after_data jsonb,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),transaction_id bigint NOT NULL DEFAULT txid_current());CREATE INDEX ON workforce.audit_log(entity_type,entity_id,id DESC);CREATE INDEX ON workforce.audit_log(actor_id,created_at DESC,id DESC);CREATE INDEX ON workforce.audit_log(created_at DESC,id DESC);`,
    );
    await q.query(`CREATE FUNCTION workforce.capture_audit_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE previous jsonb; current_row jsonb; selected_old jsonb; selected_new jsonb; context jsonb; changed text[]; entity_key text; operation text:=TG_OP; actor integer; actor_name text; actor_role text; source text;
BEGIN
 IF TG_OP<>'INSERT' THEN previous:=to_jsonb(OLD); END IF;
 IF TG_OP<>'DELETE' THEN current_row:=to_jsonb(NEW); END IF;
 SELECT array_agg(key ORDER BY key) INTO changed FROM (SELECT jsonb_object_keys(COALESCE(previous,'{}')||COALESCE(current_row,'{}')) key) fields WHERE key NOT IN ('created_at','updated_at','version','overdue_notified_at') AND previous->key IS DISTINCT FROM current_row->key;
 IF TG_OP='UPDATE' AND COALESCE(cardinality(changed),0)=0 THEN RETURN NEW; END IF;
 -- Whitelisted snapshots only: no passwords, token hashes, file bytes, addresses, phones or medical notes.
 SELECT jsonb_object_agg(key,value) INTO selected_old FROM jsonb_each(previous) WHERE key=ANY(string_to_array(TG_ARGV[0],','));
 SELECT jsonb_object_agg(key,value) INTO selected_new FROM jsonb_each(current_row) WHERE key=ANY(string_to_array(TG_ARGV[0],','));
 entity_key:=COALESCE(current_row->>'id',previous->>'id',current_row->>'session_id',previous->>'session_id');
 context:=COALESCE(NULLIF(current_setting('mwfm.audit_context',true),''),'{}')::jsonb;
 actor:=NULLIF(context->>'actorId','')::int;actor_name:=context->>'actorName';actor_role:=context->>'actorRole';source:=CASE WHEN actor IS NOT NULL THEN 'ACCOUNT' WHEN context?'actorId' THEN 'SYSTEM' ELSE 'DATABASE' END;
 IF TG_TABLE_NAME='auth_session' THEN
   operation:=CASE TG_OP WHEN 'INSERT' THEN 'LOGIN' WHEN 'UPDATE' THEN 'SESSION_REFRESH' ELSE CASE WHEN (previous->>'expires_at')::timestamptz<=clock_timestamp() THEN 'SESSION_EXPIRED' ELSE 'LOGOUT' END END;
   IF operation='SESSION_EXPIRED' THEN actor:=NULL;actor_name:=NULL;actor_role:=NULL;source:='SYSTEM';
   ELSIF actor IS NULL AND context?'actorId' THEN actor:=COALESCE(current_row->>'account_id',previous->>'account_id')::int;SELECT username,role::text INTO actor_name,actor_role FROM workforce.account WHERE id=actor;source:='SESSION';END IF;
 END IF;
 INSERT INTO workforce.audit_log(entity_type,entity_id,action,actor_id,actor_name,actor_role,actor_source,correlation_id,changed_fields,before_data,after_data) VALUES(TG_TABLE_NAME,entity_key,operation,actor,actor_name,actor_role,source,NULLIF(context->>'correlationId',''),COALESCE(changed,ARRAY[]::text[]),selected_old,selected_new);
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;RETURN NEW;
END $$;`);
    for (const [table, fields] of Object.entries(tables))
      await q.query(
        `CREATE TRIGGER audit_change AFTER INSERT OR UPDATE OR DELETE ON workforce.${table} FOR EACH ROW EXECUTE FUNCTION workforce.capture_audit_change('${fields.join(',')}')`,
      );
    await q.query(
      `CREATE FUNCTION workforce.protect_audit_log() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'Denetim kayıtları değiştirilemez veya silinemez' USING ERRCODE='23514';END$$;CREATE TRIGGER audit_log_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON workforce.audit_log FOR EACH STATEMENT EXECUTE FUNCTION workforce.protect_audit_log();`,
    );
  }
  async down(q: QueryRunner) {
    for (const table of Object.keys(tables))
      await q.query(`DROP TRIGGER audit_change ON workforce.${table}`);
    await q.query(
      'DROP TABLE workforce.audit_log;DROP FUNCTION workforce.capture_audit_change();DROP FUNCTION workforce.protect_audit_log();',
    );
  }
}