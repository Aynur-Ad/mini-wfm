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
  CatalogSnapshot,
} from './catalog-model.js';
import type { FaultCodeField } from './fault-codes.js';
const definitions = {
  reasonCode: {
    table: 'work_order_reasons',
    prefix: 'ARZ',
    parent: null,
    previous: null,
  },
  causeCode: {
    table: 'work_order_causes',
    prefix: 'SBP',
    parent: 'reason_id',
    previous: 'reasonCode',
  },
  rootCauseCode: {
    table: 'work_order_root_causes',
    prefix: 'KNK',
    parent: 'cause_id',
    previous: 'causeCode',
  },
  resolutionCode: {
    table: 'work_order_resolutions',
    prefix: 'CZM',
    parent: 'root_cause_id',
    previous: 'rootCauseCode',
  },
} as const;
const fields = Object.keys(definitions) as FaultCodeField[];
export interface CatalogPageQuery {
  search?: string;
  page?: number;
  limit?: number;
  includeInactive?: boolean;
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
const fail = (statusCode: number, message: string): never => {
  throw new RpcException({ statusCode, message });
};
function fieldFor(id: string): FaultCodeField {
  const field = fields.find(
    (key) =>
      typeof id === 'string' && id.startsWith(definitions[key].prefix + '-'),
  );
  if (!field || !/^(ARZ|SBP|KNK|CZM)-[A-Z0-9]{2}$/.test(id))
    fail(400, 'Geçersiz kod');
  return field!;
}
export function normalizeMappingCode(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') fail(400, 'Mapping kodu metin olmalıdır.');
  const normalized = (value as string).trim().toUpperCase();
  if (normalized.length > 100)
    fail(400, 'Mapping kodu en fazla 100 karakter olabilir.');
  return normalized || null;
}
function projection(field: FaultCodeField) {
  const d = definitions[field],
    alias =
      field === 'causeCode'
        ? 'reasonId'
        : field === 'rootCauseCode'
          ? 'causeId'
          : 'rootCauseId';
  return `id, code,mapping_code AS "mappingCode",updated_at AS "updatedAt",updated_by AS "updatedBy",'${field}' AS field,${d.parent ?? 'NULL::varchar'} AS "parentId",name AS description,name_en AS "descriptionEn",is_active AS active,name,name_en AS "nameEn",is_active AS "isActive"${d.parent ? `,${d.parent} AS "${alias}"` : ''}`;
}
@Injectable()
export class FailureCatalogService {
  constructor(private readonly source: DataSource) {}
  async metadata(
    manager: EntityManager = this.source.manager,
    lock?: 'SHARE' | 'UPDATE',
  ) {
    const rows = await manager.query<{ revision: number }[]>(
      `SELECT revision FROM workforce.catalog_filter WHERE id=1${lock ? ' FOR ' + lock : ''}`,
    );
    if (!rows[0])
      fail(503, 'Kod kataloğu hazır değil. Migration durumunu kontrol edin.');
    return rows[0];
  }
  async snapshot(
    manager: EntityManager = this.source.manager,
  ): Promise<CatalogSnapshot> {
    if (manager === this.source.manager)
      return this.source.transaction((tx) => this.snapshot(tx));
    const { revision } = await this.metadata(manager, 'SHARE'),
      nodes: CatalogNode[] = [];
    for (const field of fields)
      nodes.push(
        ...(await manager.query<CatalogNode[]>(
          `SELECT ${projection(field)} FROM workforce.${definitions[field].table} ORDER BY code`,
        )),
      );
    return { schemaVersion: 1, revision, nodes };
  }
  async lookup(
    ids: string[],
    manager: EntityManager = this.source.manager,
    lock = false,
  ): Promise<CatalogNode[]> {
    if (
      !Array.isArray(ids) ||
      ids.length > 200 ||
      ids.some((id) => typeof id !== 'string')
    )
      fail(400, 'Geçersiz kod listesi');
    if (lock) await this.metadata(manager, 'SHARE');
    const result: CatalogNode[] = [];
    for (const field of fields) {
      const wanted = [...new Set(ids.filter((id) => fieldFor(id) === field))];
      if (wanted.length)
        result.push(
          ...(await manager.query<CatalogNode[]>(
            `SELECT ${projection(field)} FROM workforce.${definitions[field].table} WHERE id = ANY($1::varchar[])`,
            [wanted],
          )),
        );
    }
    return result;
  }
  async selectionNodes(
    selection: Partial<Record<FaultCodeField, unknown>>,
    manager: EntityManager,
  ) {
    return this.lookup(
      fields.flatMap((field) =>
        typeof selection[field] === 'string'
          ? [selection[field] as string]
          : [],
      ),
      manager,
      true,
    );
  }
  async children(
    field: FaultCodeField,
    parentId?: string,
    query: CatalogPageQuery = {},
  ): Promise<CatalogPage> {
    if (!fields.includes(field)) fail(400, 'Geçersiz kod alanı');
    const d = definitions[field],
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
      typeof includeInactive !== 'boolean'
    )
      fail(400, 'Geçersiz katalog sorgusu');
    if (
      includeInactive &&
      requestContext.getStore()?.actor?.role !== AccountRole.ADMIN
    )
      fail(403, 'Pasif kod listesi için Yönetici yetkisi gerekir');
    if (d.previous && (!parentId || fieldFor(parentId) !== d.previous))
      fail(400, 'Geçersiz üst kod');
    return this.source.transaction(async (manager) => {
      const { revision } = await this.metadata(manager, 'SHARE');
      if (d.previous) {
        const parent = (await this.lookup([parentId!], manager))[0];
        if (!parent || (!includeInactive && !parent.active))
          fail(400, 'Geçersiz üst kod');
      }
      const term = search
        .toLocaleLowerCase('tr')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/ı/g, 'i');
      const args: unknown[] = [term];
      const where = `${includeInactive ? 'TRUE' : 'is_active = true'} AND strpos(translate(lower(code || ' ' || name || ' ' || name_en || ' ' || COALESCE(mapping_code,'')), 'çğıöşüİ', 'cgiosui'),$1)>0${d.parent ? ` AND ${d.parent}=$2` : ''}`;
      if (d.parent) args.push(parentId);
      const count = await manager.query<{ total: number }[]>(
        `SELECT COUNT(*)::int AS total FROM workforce.${d.table} WHERE ${where}`,
        args,
      );
      const data = await manager.query<CatalogNode[]>(
        `SELECT ${projection(field)} FROM workforce.${d.table} WHERE ${where} ORDER BY code,id LIMIT $${args.length + 1} OFFSET $${args.length + 2}`,
        [...args, limit, (page - 1) * limit],
      );
      return { data, total: count[0].total, page, limit, revision };
    });
  }
  async mutate(
    action: CatalogAction,
    expectedRevision: number,
  ): Promise<CatalogMutationResult> {
    const actor = requestContext.getStore()?.actor;
    if (actor?.role !== AccountRole.ADMIN)
      fail(403, 'Bu işlem için Yönetici yetkisi gerekir');
    if (
      !Number.isInteger(expectedRevision) ||
      expectedRevision < 1 ||
      !action ||
      !['add', 'edit', 'delete', 'reset'].includes(action.kind)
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
        // Local to this transaction: pool connections never retain another request's actor.
        await manager.query("SELECT set_config('ekipera.actor',$1,true)", [
          actor!.username,
        ]);
        const affectedFields: FaultCodeField[] = [];
        let node: CatalogNode | undefined;
        if (action.kind === 'reset') {
          for (const field of [...fields].reverse())
            await manager.query(
              `UPDATE workforce.${definitions[field].table} SET is_active=false WHERE is_active`,
            );
          for (const item of defaultCatalog().nodes)
            await this.upsertDefault(manager, item);
          affectedFields.push(...fields);
        } else {
          const field =
            action.kind === 'add' ? action.field : fieldFor(action.id);
          if (!fields.includes(field)) fail(400, 'Geçersiz kod alanı');
          const d = definitions[field],
            old =
              action.kind === 'add'
                ? undefined
                : (await this.lookup([action.id], manager))[0];
          if (action.kind !== 'add' && !old) fail(404, 'Kod bulunamadı');
          if (action.kind === 'delete')
            affectedFields.push(
              ...(await this.deactivate(manager, field, [action.id])),
            );
          else {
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
            const code = (action.code ?? old?.code ?? '').trim().toUpperCase(),
              description = (
                action.description ??
                old?.description ??
                ''
              ).trim();
            const descriptionEn =
              action.descriptionEn === undefined
                ? (old?.descriptionEn ?? description)
                : action.descriptionEn.trim() || description;
            const mappingCode =
              action.mappingCode === undefined
                ? (old?.mappingCode ?? null)
                : normalizeMappingCode(action.mappingCode);
            const active = action.isActive ?? old?.active ?? true,
              parentId =
                action.kind === 'add' ? action.parentId : old!.parentId;
            if (
              !new RegExp(`^${d.prefix}-[A-Z0-9]{2}$`).test(code) ||
              !description ||
              description.length > 240 ||
              !descriptionEn ||
              descriptionEn.length > 240 ||
              typeof active !== 'boolean'
            )
              fail(400, 'Kod biçimi, açıklama veya aktiflik geçersiz');
            if (d.previous) {
              if (!parentId || fieldFor(parentId) !== d.previous)
                fail(400, 'Geçersiz üst kod');
              const parent = (await this.lookup([parentId!], manager))[0];
              if (!parent) fail(400, 'Geçersiz üst kod');
              if (active && !parent.active)
                fail(
                  409,
                  'Bu kodu aktifleştirmeden önce üst kodu aktif hale getirin.',
                );
            } else if (parentId !== null)
              fail(400, 'Neden kodunun üst kodu olamaz');
            if (action.kind === 'add' || code !== old!.id) {
              if ((await this.lookup([code], manager)).length)
                fail(409, 'Bu kod numarası daha önce kullanılmış');
            }
            if (action.kind === 'edit' && code !== old!.id) {
              const columns: Record<FaultCodeField, string> = {
                reasonCode: 'reason_code',
                causeCode: 'cause_code',
                rootCauseCode: 'root_cause_code',
                resolutionCode: 'resolution_code',
              };
              const used = await manager.query<{ found: boolean }[]>(
                `SELECT EXISTS(SELECT 1 FROM workforce.work_order WHERE fault_code_version='edas-v2' AND "${columns[field]}"=$1) AS found`,
                [old!.id],
              );
              if (used[0]?.found)
                fail(
                  409,
                  'İş emirlerinde kullanılan kod numarası değiştirilemez.',
                );
              const child = fields[fields.indexOf(field) + 1];
              if (child) affectedFields.push(child);
            }
            const result =
              action.kind === 'add'
                ? await manager.query<CatalogNode[]>(
                    `INSERT INTO workforce.${d.table} (id,code,name,name_en,mapping_code,is_active${d.parent ? ',' + d.parent : ''}) VALUES ($1,$1,$2,$3,$4,$5${d.parent ? ',$6' : ''}) RETURNING ${projection(field)}`,
                    [
                      code,
                      description,
                      descriptionEn,
                      mappingCode,
                      active,
                      ...(d.parent ? [parentId] : []),
                    ],
                  )
                : await manager.query<[CatalogNode[], number]>(
                    `UPDATE workforce.${d.table} SET id=$1,code=$1,name=$2,name_en=$3,mapping_code=$4,is_active=$5 WHERE id=$6 RETURNING ${projection(field)}`,
                    [
                      code,
                      description,
                      descriptionEn,
                      mappingCode,
                      active,
                      old!.id,
                    ],
                  );
            // PostgreSQL TypeORM returns [rows, affectedCount] for UPDATE, rows for INSERT.
            node =
              action.kind === 'add'
                ? (result as CatalogNode[])[0]
                : (result as [CatalogNode[], number])[0][0];
            if (!node) fail(500, 'Güncellenen kod okunamadı');
            affectedFields.push(field);
            if (!active)
              affectedFields.push(
                ...(await this.deactivate(manager, field, [code])),
              );
          }
        }
        const revision = current.revision + 1;
        await manager.query(
          'UPDATE workforce.catalog_filter SET revision=$1 WHERE id=1',
          [revision],
        );
        return { revision, node, affectedFields: [...new Set(affectedFields)] };
      })
      .catch((error: unknown) => {
        const pg = error as {
          code?: string;
          constraint?: string;
          driverError?: { code?: string; constraint?: string };
        };
        const detail = pg.driverError ?? pg;
        if (
          detail.code === '23505' &&
          detail.constraint?.endsWith('_active_mapping_code')
        )
          fail(
            409,
            'Bu mapping kodu başka bir aktif kayıtta kullanılıyor. Önce diğer kaydı pasife alın veya farklı mapping kodu girin.',
          );
        throw error;
      });
  }
  async update(
    field: FaultCodeField,
    id: string,
    patch: {
      code?: string;
      name?: string;
      nameEn?: string;
      mappingCode?: string | null;
      isActive?: boolean;
    },
    expectedRevision: number,
  ) {
    if (!fields.includes(field) || fieldFor(id) !== field)
      fail(400, 'Kod alanı ve kimliği uyuşmuyor');
    return this.mutate(
      {
        kind: 'edit',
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
  private async deactivate(
    manager: EntityManager,
    field: FaultCodeField,
    initialIds: string[],
  ) {
    let ids = initialIds;
    const affected: FaultCodeField[] = [];
    for (const level of fields.slice(fields.indexOf(field))) {
      const d = definitions[level];
      if (level !== field) {
        if (!ids.length) break;
        const children = await manager.query<{ id: string }[]>(
          `SELECT id FROM workforce.${d.table} WHERE ${d.parent}=ANY($1::varchar[])`,
          [ids],
        );
        ids = children.map((row) => row.id);
      }
      if (ids.length) {
        await manager.query(
          `UPDATE workforce.${d.table} SET is_active=false WHERE id = ANY($1::varchar[]) AND is_active`,
          [ids],
        );
        affected.push(level);
      }
    }
    return affected;
  }
  async findActiveByMappingCode(mappingCode: string, field?: FaultCodeField) {
    const normalized = normalizeMappingCode(mappingCode);
    if (!normalized) fail(400, 'Mapping kodu gereklidir.');
    if (field && !fields.includes(field)) fail(400, 'Geçersiz kod alanı');
    const result: CatalogNode[] = [];
    for (const key of fields)
      if (!field || key === field)
        result.push(
          ...(await this.source.manager.query<CatalogNode[]>(
            `SELECT ${projection(key)} FROM workforce.${definitions[key].table} WHERE is_active = true AND mapping_code=$1`,
            [normalized],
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
    const ids = [
      ...new Set(
        orders
          .filter((order) => order.faultCodeVersion === 'edas-v2')
          .flatMap((order) =>
            fields.flatMap((field) => (order[field] ? [order[field]!] : [])),
          ),
      ),
    ];
    const nodes: CatalogNode[] = [];
    for (let offset = 0; offset < ids.length; offset += 200)
      nodes.push(...(await this.lookup(ids.slice(offset, offset + 200))));
    const map = new Map(nodes.map((node) => [node.id, node]));
    return orders.map((order) =>
      Object.assign(
        {},
        order,
        Object.fromEntries(
          fields.map((field) => [
            field.replace(/Code$/, 'MappingCode'),
            order.faultCodeVersion === 'edas-v2' && order[field]
              ? (map.get(order[field]!)?.mappingCode ?? null)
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
  private async upsertDefault(manager: EntityManager, item: CatalogNode) {
    const d = definitions[item.field];
    await manager.query(
      `INSERT INTO workforce.${d.table} (id,code,name,name_en,is_active${d.parent ? ',' + d.parent : ''}) VALUES ($1,$1,$2,$3,true${d.parent ? ',$4' : ''}) ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,name_en=EXCLUDED.name_en,is_active=true${d.parent ? ',' + d.parent + '=EXCLUDED.' + d.parent : ''}`,
      [
        item.id,
        item.description,
        item.descriptionEn,
        ...(d.parent ? [item.parentId] : []),
      ],
    );
  }
}
