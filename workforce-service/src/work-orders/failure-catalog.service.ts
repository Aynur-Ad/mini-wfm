import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { AccountRole } from '../accounts/account-role.js';
import { requestContext } from '../common/logging/request-context.js';
import { defaultCatalog } from './catalog-model.js';
import type {
  CatalogAction,
  CatalogNode,
  CatalogChain,
  ChainContext,
} from './catalog-types.js';
import type { FaultCodeField, FaultSelection } from './fault-codes.js';
const fields: FaultCodeField[] = [
  'reasonCode',
  'causeCode',
  'rootCauseCode',
  'resolutionCode',
];
const tables = [
  'reason_code',
  'cause_code',
  'root_cause_code',
  'solution_code',
];
const prefixes = ['ARZ', 'SBP', 'KNK', 'CZM'];
const columns = ['reason_id', 'cause_id', 'root_cause_id', 'resolution_id'];
const aliases = ['r', 'c', 'k', 's'];
const joins = `FROM workforce.catalog_filter f JOIN workforce.reason_code r ON r.id=f.reason_id
 LEFT JOIN workforce.cause_code c ON c.id=f.cause_id
 LEFT JOIN workforce.root_cause_code k ON k.id=f.root_cause_id
 LEFT JOIN workforce.solution_code s ON s.id=f.resolution_id`;
const fail = (statusCode: number, message: string): never => {
  throw new RpcException({ statusCode, message });
};
function fieldFor(code: string): FaultCodeField {
  const i = prefixes.findIndex(
    (p) =>
      typeof code === 'string' && new RegExp(`^${p}-[A-Z0-9]{2}$`).test(code),
  );
  if (i < 0) fail(400, 'Geçersiz kod');
  return fields[i];
}
function indexFor(field: FaultCodeField) {
  const i = fields.indexOf(field);
  if (i < 0) fail(400, 'Geçersiz kod alanı');
  return i;
}
function projection(field: FaultCodeField, alias = '') {
  const p = alias ? alias + '.' : '';
  return `${p}id, ${p}code,${p}mapping_code AS "mappingCode",${p}updated_at AS "updatedAt",${p}updated_by AS "updatedBy",'${field}' AS field,${p}name AS description,${p}name_en AS "descriptionEn",${p}is_active AS active,${p}name,${p}name_en AS "nameEn",${p}is_active AS "isActive"`;
}
export function normalizeMappingCode(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value !== 'string') fail(400, 'Mapping kodu metin olmalıdır.');
  const normalized = (value as string).trim().toUpperCase();
  if (normalized.length > 100)
    fail(400, 'Mapping kodu en fazla 100 karakter olabilir.');
  return normalized || null;
}
export interface CatalogPageQuery extends ChainContext {
  flexible?: boolean;
  search?: string;
  page?: number;
  limit?: number;
  includeInactive?: boolean;
  definitionsOnly?: boolean;
}
export interface CatalogPage {
  data: CatalogNode[];
  total: number;
  page: number;
  limit: number;
  revision: number;
}
export interface CatalogMutationResult {
  revision: number;
  node?: CatalogNode;
  affectedFields: FaultCodeField[];
}
@Injectable()
export class FailureCatalogService {
  constructor(private readonly source: DataSource) {}
  async metadata(
    manager: EntityManager = this.source.manager,
    lock?: 'SHARE' | 'UPDATE',
  ) {
    const rows = await manager.query<{ revision: number }[]>(
      `SELECT revision FROM workforce.catalog_metadata WHERE id=1${lock ? ' FOR ' + lock : ''}`,
    );
    if (!rows[0])
      fail(503, 'Kod kataloğu hazır değil. Migration durumunu kontrol edin.');
    return rows[0];
  }
  async snapshot(manager: EntityManager = this.source.manager): Promise<{
    schemaVersion: 2;
    revision: number;
    nodes: CatalogNode[];
    chains: CatalogChain[];
  }> {
    if (manager === this.source.manager)
      return this.source.transaction((tx) => this.snapshot(tx));
    const { revision } = await this.metadata(manager, 'SHARE');
    const nodes: CatalogNode[] = [];
    for (const field of fields)
      nodes.push(
        ...(await manager.query<CatalogNode[]>(
          `SELECT ${projection(field)} FROM workforce.${tables[indexFor(field)]} ORDER BY code`,
        )),
      );
    const chains = await manager.query<CatalogChain[]>(
      `SELECT id,reason_id AS "reasonId",cause_id AS "causeId",root_cause_id AS "rootCauseId",resolution_id AS "resolutionId",is_active AS "isActive" FROM workforce.catalog_filter ORDER BY id`,
    );
    return { schemaVersion: 2, revision, nodes, chains };
  }
  async lookup(
    codes: string[],
    manager: EntityManager = this.source.manager,
    lock = false,
  ): Promise<CatalogNode[]> {
    if (
      !Array.isArray(codes) ||
      codes.length > 200 ||
      codes.some((c) => typeof c !== 'string')
    )
      fail(400, 'Geçersiz kod listesi');
    if (lock) await this.metadata(manager, 'SHARE');
    const result: CatalogNode[] = [];
    for (const field of fields) {
      const wanted = [
        ...new Set(codes.filter((code) => fieldFor(code) === field)),
      ];
      if (wanted.length)
        result.push(
          ...(await manager.query<CatalogNode[]>(
            `SELECT ${projection(field)} FROM workforce.${tables[indexFor(field)]} WHERE code = ANY($1::varchar[])`,
            [wanted],
          )),
        );
    }
    return result;
  }
  async selectionNodes(
    selection: FaultSelection,
    manager: EntityManager,
    current?: FaultSelection,
  ) {
    const codes = fields.flatMap((field) =>
      typeof selection[field] === 'string' ? [selection[field] as string] : [],
    );
    const nodes = await this.lookup(codes, manager, true);
    const last = fields.reduce(
      (max, f, i) => (selection[f] != null ? i : max),
      -1,
    );
    if (last >= 0 && selection.faultCodeVersion === 'edas-v2') {
      if (
        fields.some(
          (f) =>
            selection[f] != null &&
            (typeof selection[f] !== 'string' ||
              fieldFor(selection[f] as string) !== f),
        )
      )
        fail(400, 'Geçersiz kod seçimi');
      const selected = fields.filter((f) => selection[f] != null);
      const unchanged =
        current?.faultCodeVersion === 'edas-v2' &&
        fields.every((f) => (current[f] ?? null) === (selection[f] ?? null));
      const checks = selected.map(
        (f, i) => `${aliases[indexFor(f)]}.code=$${i + 1}`,
      );
      if (!unchanged)
        checks.push(
          'f.is_active',
          ...aliases.slice(0, last + 1).map((a) => `${a}.is_active`),
        );
      const [row] = await manager.query<{ found: boolean }[]>(
        `SELECT EXISTS(SELECT 1 ${joins} WHERE ${checks.join(' AND ')}) AS found`,
        selected.map((f) => selection[f]),
      );
      if (!row?.found)
        fail(400, 'Seçilen kodlar geçerli bir katalog zinciri oluşturmuyor');
    }
    // Adapter for the existing legacy-v1/edas-v2 code-value validator; record IDs stay numeric in storage and API.
    return nodes.map((n) => ({
      ...n,
      id: n.code,
      chainValidated: true,
      parentId: fields.indexOf(n.field)
        ? ((selection[fields[fields.indexOf(n.field) - 1]] as string) ?? null)
        : null,
    }));
  }
  private context(
    field: FaultCodeField,
    parentId: string | undefined,
    query: ChainContext,
  ): ChainContext {
    const i = indexFor(field),
      result = { ...query };
    if (i && parentId && !result[fields[i - 1] as keyof ChainContext])
      result[fields[i - 1] as keyof ChainContext] = parentId;
    for (let j = 0; j < i; j++)
      if (
        !result[fields[j] as keyof ChainContext] ||
        fieldFor(result[fields[j] as keyof ChainContext]!) !== fields[j]
      )
        fail(400, 'Önceki kod seçimlerinin tamamı gereklidir');
    return result;
  }
  async children(
    field: FaultCodeField,
    parentId?: string,
    query: CatalogPageQuery = {},
  ): Promise<CatalogPage> {
    const i = indexFor(field),
      page = query.page ?? 1,
      limit = query.limit ?? 40,
      search = query.search?.trim() ?? '',
      includeInactive = query.includeInactive ?? false;
    if (
      !Number.isInteger(page) ||
      page < 1 ||
      page > 100000 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      search.length > 240 ||
      typeof includeInactive !== 'boolean' ||
      (query.flexible !== undefined && typeof query.flexible !== 'boolean') ||
      (query.definitionsOnly !== undefined &&
        typeof query.definitionsOnly !== 'boolean')
    )
      fail(400, 'Geçersiz katalog sorgusu');
    if (
      (includeInactive || query.definitionsOnly) &&
      requestContext.getStore()?.actor?.role !== AccountRole.ADMIN
    )
      fail(403, 'Pasif kod listesi için Yönetici yetkisi gerekir');
    const context = query.definitionsOnly
      ? {}
      : query.flexible
        ? { ...query }
        : this.context(field, parentId, query);
    if (query.flexible)
      for (const f of fields)
        if (
          context[f] != null &&
          (typeof context[f] !== 'string' || fieldFor(context[f]!) !== f)
        )
          fail(400, 'Geçersiz kod filtresi');
    return this.source.transaction(async (manager) => {
      const { revision } = await this.metadata(manager, 'SHARE');
      const term = search
        .toLocaleLowerCase('tr')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/ı/g, 'i');
      const args: unknown[] = [term];
      let where = `${includeInactive ? 'TRUE' : 'n.is_active'} AND strpos(translate(lower(n.code || ' ' || n.name || ' ' || n.name_en || ' ' || COALESCE(n.mapping_code,'')), 'çğıöşüİ','cgiosui'),$1)>0`;
      if (
        !query.definitionsOnly &&
        (query.flexible || i > 0 || !includeInactive)
      ) {
        const checks = [`f.${columns[i]}=n.id`];
        const selected = query.flexible
          ? fields.filter((f) => f !== field && context[f] != null)
          : fields.slice(0, i);
        for (const f of selected) {
          args.push(context[f]);
          checks.push(`${aliases[indexFor(f)]}.code=$${args.length}`);
        }
        checks.push('f.is_active');
        if (!includeInactive) {
          const last = Math.max(i, ...selected.map(indexFor));
          checks.push(
            ...aliases.slice(0, last + 1).map((a) => `${a}.is_active`),
          );
        }
        where += ` AND EXISTS(SELECT 1 ${joins} WHERE ${checks.join(' AND ')})`;
      }
      const [count] = await manager.query<{ total: number }[]>(
        `SELECT COUNT(*)::int AS total FROM workforce.${tables[i]} n WHERE ${where}`,
        args,
      );
      const data = await manager.query<CatalogNode[]>(
        `SELECT ${projection(field, 'n')} FROM workforce.${tables[i]} n WHERE ${where} ORDER BY n.code,n.id LIMIT $${args.length + 1} OFFSET $${args.length + 2}`,
        [...args, limit, (page - 1) * limit],
      );
      return { data, total: count.total, page, limit, revision };
    });
  }
  private async nodeById(
    manager: EntityManager,
    field: FaultCodeField,
    id: number,
  ) {
    if (!Number.isSafeInteger(id) || id < 1)
      fail(400, 'Geçersiz sayısal kod kimliği');
    const [node] = await manager.query<CatalogNode[]>(
      `SELECT ${projection(field)} FROM workforce.${tables[indexFor(field)]} WHERE id=$1`,
      [id],
    );
    if (!node) fail(404, 'Kod bulunamadı');
    return node;
  }
  private async link(
    manager: EntityManager,
    field: FaultCodeField,
    node: CatalogNode,
    context: ChainContext,
    unlink = false,
  ) {
    const i = indexFor(field);
    const ctx = this.context(field, undefined, context);
    const before = await this.lookup(
      fields.slice(0, i).map((f) => ctx[f as keyof ChainContext]!),
      manager,
    );
    if (before.length !== i) fail(400, 'Geçersiz üst kod');
    const ids = fields
      .slice(0, i)
      .map((f) => before.find((n) => n.field === f)!.id);
    ids.push(node.id);
    const prefix = columns
      .slice(0, i + 1)
      .map((c, j) => `${c}=$${j + 1}`)
      .join(' AND ');
    if (unlink) {
      const result = await manager.query<[unknown[], number]>(
        `UPDATE workforce.catalog_filter SET is_active=false,updated_at=clock_timestamp(),updated_by=current_setting('ekipera.actor',true) WHERE ${prefix} AND is_active RETURNING id`,
        ids,
      );
      if (!result[0]?.length) fail(404, 'Zincir bağlantısı bulunamadı');
      return;
    }
    if (i > 1) {
      const [row] = await manager.query<{ found: boolean }[]>(
        `SELECT EXISTS(SELECT 1 FROM workforce.catalog_filter WHERE ${columns
          .slice(0, i)
          .map((c, j) => `${c}=$${j + 1}`)
          .join(' AND ')} AND is_active) AS found`,
        ids.slice(0, i),
      );
      if (!row?.found) fail(400, 'Önce üst kod zincirini tanımlayın');
    }
    const values = [...ids, ...Array(4 - ids.length).fill(null)];
    await manager.query(
      `INSERT INTO workforce.catalog_filter(reason_id,cause_id,root_cause_id,resolution_id,updated_by) VALUES($1,$2,$3,$4,current_setting('ekipera.actor',true)) ON CONFLICT ON CONSTRAINT "UQ_catalog_filter_chain" DO UPDATE SET is_active=true,updated_at=clock_timestamp(),updated_by=current_setting('ekipera.actor',true)`,
      values,
    );
  }
  async mutate(
    action: CatalogAction,
    expectedRevision: number,
  ): Promise<CatalogMutationResult> {
    const actor = requestContext.getStore()?.actor;
    if (actor?.role !== AccountRole.ADMIN)
      fail(403, 'Bu işlem için Yönetici yetkisi gerekir');
    if (
      !Number.isSafeInteger(expectedRevision) ||
      expectedRevision < 1 ||
      !action ||
      !['add', 'edit', 'delete', 'link', 'unlink', 'reset'].includes(
        action.kind,
      )
    )
      fail(400, 'Geçersiz katalog işlemi');
    return this.source
      .transaction(async (manager) => {
        const current = await this.metadata(manager, 'UPDATE');
        if (current.revision !== expectedRevision)
          fail(
            409,
            'Katalog başka bir kullanıcı tarafından güncellendi. Yenileyip tekrar deneyin.',
          );
        await manager.query("SELECT set_config('ekipera.actor',$1,true)", [
          actor!.username,
        ]);
        let node: CatalogNode | undefined;
        if (action.kind === 'reset') {
          for (const table of tables)
            await manager.query(
              `UPDATE workforce.${table} SET is_active=false WHERE is_active`,
            );
          await manager.query(
            "UPDATE workforce.catalog_filter SET is_active=false,updated_at=clock_timestamp(),updated_by=current_setting('ekipera.actor',true)",
          );
          const defaults = defaultCatalog().nodes;
          for (const item of defaults)
            await manager.query(
              `INSERT INTO workforce.${tables[indexFor(item.field)]}(code,name,name_en,is_active) VALUES($1,$2,$3,true) ON CONFLICT(code) DO UPDATE SET name=EXCLUDED.name,name_en=EXCLUDED.name_en,is_active=true`,
              [item.code, item.description, item.descriptionEn],
            );
          for (const item of defaults) {
            const [fresh] = await this.lookup([item.code], manager);
            const context: ChainContext = {};
            let cursor = item;
            while (cursor.parentId) {
              const parent = defaults.find((n) => n.code === cursor.parentId)!;
              context[parent.field as keyof ChainContext] = parent.code;
              cursor = parent;
            }
            await this.link(manager, item.field, fresh, context);
          }
        } else {
          const i = indexFor(action.field);
          const old =
            action.kind === 'add'
              ? undefined
              : await this.nodeById(manager, action.field, action.id);
          if (action.kind === 'link' || action.kind === 'unlink')
            await this.link(
              manager,
              action.field,
              old!,
              action.context,
              action.kind === 'unlink',
            );
          else if (action.kind === 'delete') {
            const result = await manager.query<[CatalogNode[], number]>(
              `UPDATE workforce.${tables[i]} SET is_active=false WHERE id=$1 RETURNING ${projection(action.field)}`,
              [old!.id],
            );
            node = result[0][0];
          } else {
            if (
              (action.code !== undefined && typeof action.code !== 'string') ||
              (action.description !== undefined &&
                typeof action.description !== 'string') ||
              (action.descriptionEn !== undefined &&
                typeof action.descriptionEn !== 'string') ||
              (action.isActive !== undefined &&
                typeof action.isActive !== 'boolean')
            )
              fail(400, 'Geçersiz güncelleme alanı');
            const code = (action.code ?? old?.code ?? '').trim().toUpperCase();
            const description = (
              action.description ??
              old?.description ??
              ''
            ).trim();
            const descriptionEn =
              action.descriptionEn?.trim() || old?.descriptionEn || description;
            const active = action.isActive ?? old?.active ?? true;
            const mapping =
              action.mappingCode === undefined
                ? (old?.mappingCode ?? null)
                : normalizeMappingCode(action.mappingCode);
            if (
              !new RegExp(`^${prefixes[i]}-[A-Z0-9]{2}$`).test(code) ||
              !description ||
              description.length > 240 ||
              descriptionEn.length > 240 ||
              typeof active !== 'boolean'
            )
              fail(400, 'Kod biçimi, açıklama veya aktiflik geçersiz');
            if (old && old.code !== code) {
              const [used] = await manager.query<{ found: boolean }[]>(
                `SELECT EXISTS(SELECT 1 FROM workforce.work_order WHERE fault_code_version='edas-v2' AND ${['reason_code', 'cause_code', 'root_cause_code', 'resolution_code'][i]}=$1) AS found`,
                [old.code],
              );
              if (used?.found)
                fail(
                  409,
                  'İş emirlerinde kullanılan kod numarası değiştirilemez.',
                );
            }
            if (action.kind === 'add') {
              [node] = await manager.query<CatalogNode[]>(
                `INSERT INTO workforce.${tables[i]}(code,name,name_en,mapping_code,is_active) VALUES($1,$2,$3,$4,$5) RETURNING ${projection(action.field)}`,
                [code, description, descriptionEn, mapping, active],
              );
              const context = this.context(
                action.field,
                action.parentId ?? undefined,
                action.context ?? {},
              );
              await this.link(manager, action.field, node!, context);
            } else {
              const result = await manager.query<[CatalogNode[], number]>(
                `UPDATE workforce.${tables[i]} SET code=$1,name=$2,name_en=$3,mapping_code=$4,is_active=$5 WHERE id=$6 RETURNING ${projection(action.field)}`,
                [code, description, descriptionEn, mapping, active, old!.id],
              );
              node = result[0][0];
            }
          }
        }
        const revision = current.revision + 1;
        await manager.query(
          'UPDATE workforce.catalog_metadata SET revision=$1 WHERE id=1',
          [revision],
        );
        return { revision, node, affectedFields: fields };
      })
      .catch((error: unknown) => {
        const pg = error as {
          code?: string;
          constraint?: string;
          driverError?: { code?: string; constraint?: string };
        };
        const detail = pg.driverError ?? pg;
        if (detail.code === '23505')
          fail(
            409,
            detail.constraint?.endsWith('_active_mapping_code')
              ? 'Bu mapping kodu başka bir aktif kayıtta kullanılıyor.'
              : 'Bu kod numarası daha önce kullanılmış. Mevcut kodu zincire bağlayabilirsiniz.',
          );
        throw error;
      });
  }
  async update(
    field: FaultCodeField,
    id: number,
    patch: {
      code?: string;
      name?: string;
      nameEn?: string;
      mappingCode?: string | null;
      isActive?: boolean;
    },
    expectedRevision: number,
  ) {
    return this.mutate(
      {
        kind: 'edit',
        field,
        id,
        code: patch.code,
        description: patch.name,
        descriptionEn: patch.nameEn,
        mappingCode: patch.mappingCode,
        isActive: patch.isActive,
      },
      expectedRevision,
    );
  }
  async findActiveByMappingCode(mappingCode: string, field?: FaultCodeField) {
    const code = normalizeMappingCode(mappingCode);
    if (!code) fail(400, 'Mapping kodu gereklidir.');
    if (field) indexFor(field);
    const result: CatalogNode[] = [];
    for (const key of fields)
      if (!field || key === field)
        result.push(
          ...(await this.source.manager.query<CatalogNode[]>(
            `SELECT ${projection(key)} FROM workforce.${tables[indexFor(key)]} WHERE is_active AND mapping_code=$1`,
            [code],
          )),
        );
    return result;
  }
  async enrichOrders<
    T extends {
      faultCodeVersion?: string;
      reasonCode?: string | null;
      causeCode?: string | null;
      rootCauseCode?: string | null;
      resolutionCode?: string | null;
    },
  >(orders: T[]) {
    const codes = [
      ...new Set(
        orders
          .filter((o) => o.faultCodeVersion === 'edas-v2')
          .flatMap((o) => fields.flatMap((f) => (o[f] ? [o[f]!] : []))),
      ),
    ];
    const nodes: CatalogNode[] = [];
    for (let i = 0; i < codes.length; i += 200)
      nodes.push(...(await this.lookup(codes.slice(i, i + 200))));
    const map = new Map(nodes.map((n) => [n.code, n]));
    return orders.map((o) =>
      Object.assign(
        {},
        o,
        Object.fromEntries(
          fields.map((f) => [
            f.replace(/Code$/, 'MappingCode'),
            o.faultCodeVersion === 'edas-v2' && o[f]
              ? (map.get(o[f]!)?.mappingCode ?? null)
              : null,
          ]),
        ),
      ),
    );
  }
  async enrichOrder<
    T extends {
      faultCodeVersion?: string;
      reasonCode?: string | null;
      causeCode?: string | null;
      rootCauseCode?: string | null;
      resolutionCode?: string | null;
    },
  >(order: T) {
    return (await this.enrichOrders([order]))[0];
  }
}
