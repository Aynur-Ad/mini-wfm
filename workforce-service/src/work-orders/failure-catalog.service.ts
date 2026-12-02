import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { AccountRole } from '../accounts/account-role.js';
import { requestContext } from '../common/logging/request-context.js';
import {
  applyCatalogAction,
  defaultCatalog,
  validCatalog,
} from './catalog-model.js';
import type { CatalogAction, CatalogSnapshot } from './catalog-model.js';
import type { FaultCodeField } from './fault-codes.js';
const fail = (statusCode: number, message: string): never => {
  throw new RpcException({ statusCode, message });
};
@Injectable()
export class FailureCatalogService {
  constructor(private readonly source: DataSource) {}
  async snapshot(
    manager: EntityManager = this.source.manager,
    lock = false,
  ): Promise<CatalogSnapshot> {
    const seed = defaultCatalog();
    // The singleton is seeded from the original catalog, never from browser storage.
    await manager.query(
      'INSERT INTO workforce.failure_code_catalog (id, revision, nodes) VALUES (1,1,$1::jsonb) ON CONFLICT (id) DO NOTHING',
      [JSON.stringify(seed.nodes)],
    );
    const rows = await manager.query<
      { revision: number; nodes: CatalogSnapshot['nodes'] }[]
    >(
      `SELECT revision, nodes FROM workforce.failure_code_catalog WHERE id=1${lock ? ' FOR SHARE' : ''}`,
    );
    const snapshot: CatalogSnapshot = { schemaVersion: 1, ...rows[0] };
    if (!validCatalog(snapshot)) fail(503, 'Katalog verisi okunamadı');
    return snapshot;
  }
  async children(field: FaultCodeField, parentId?: string) {
    const snapshot = await this.snapshot(),
      fields = ['reasonCode', 'causeCode', 'rootCauseCode', 'resolutionCode'],
      index = fields.indexOf(field);
    if (
      index < 0 ||
      (index > 0 &&
        !snapshot.nodes.some(
          (node) =>
            node.id === parentId &&
            node.field === fields[index - 1] &&
            node.active,
        ))
    )
      fail(400, 'Geçersiz üst kod');
    return snapshot.nodes.filter(
      (node) =>
        node.active &&
        node.field === field &&
        (!index || node.parentId === parentId),
    );
  }
  async mutate(
    action: CatalogAction,
    expectedRevision: number,
  ): Promise<CatalogSnapshot> {
    if (requestContext.getStore()?.actor?.role !== AccountRole.ADMIN)
      fail(403, 'Bu işlem için Yönetici yetkisi gerekir');
    if (
      !Number.isInteger(expectedRevision) ||
      expectedRevision < 1 ||
      !action ||
      !['add', 'edit', 'delete', 'reset'].includes(action.kind)
    )
      fail(400, 'Geçersiz katalog işlemi');
    return this.source.transaction(async (manager) => {
      await this.snapshot(manager);
      const rows = await manager.query<
        { revision: number; nodes: CatalogSnapshot['nodes'] }[]
      >(
        'SELECT revision,nodes FROM workforce.failure_code_catalog WHERE id=1 FOR UPDATE',
      );
      const current: CatalogSnapshot = { schemaVersion: 1, ...rows[0] };
      if (current.revision !== expectedRevision)
        fail(
          409,
          'Katalog başka bir kullanıcı tarafından güncellendi. Yenileyip tekrar deneyin.',
        );
      if (action.kind === 'edit') {
        const old = current.nodes.find((node) => node.id === action.id);
        if (old && action.code?.trim().toUpperCase() !== old.code) {
          const columns: Record<FaultCodeField, string> = {
            reasonCode: 'reason_code',
            causeCode: 'cause_code',
            rootCauseCode: 'root_cause_code',
            resolutionCode: 'resolution_code',
          };
          const used = await manager.query<{ found: boolean }[]>(
            `SELECT EXISTS(SELECT 1 FROM workforce.work_order WHERE fault_code_version='edas-v2' AND "${columns[old.field]}"=$1) AS found`,
            [old.code],
          );
          if (used[0]?.found)
            fail(409, 'İş emirlerinde kullanılan kod numarası değiştirilemez.');
        }
      }
      let next: CatalogSnapshot;
      try {
        next = applyCatalogAction(current, action);
      } catch (error) {
        fail(
          400,
          error instanceof Error ? error.message : 'Geçersiz katalog işlemi',
        );
      }
      await manager.query(
        'UPDATE workforce.failure_code_catalog SET revision=$1,nodes=$2::jsonb WHERE id=1',
        [next!.revision, JSON.stringify(next!.nodes)],
      );
      return next!;
    });
  }
}
