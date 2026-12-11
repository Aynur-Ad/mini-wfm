import 'reflect-metadata';
import { firstValueFrom, of, throwError } from 'rxjs';
import { describe, it, expect, vi } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  FailureCodesController,
  ParentCodeQuery,
} from './failure-codes.controller.js';
import type { WorkforceClient } from '../common/clients/workforce-client.js';
import { ROLES_KEY } from '../common/decorators/roles.decorator.js';
import { AccountRole } from '../accounts/account-role.js';
describe('FailureCodesController', () => {
  it('esnek seçim ve çözüm filtresini neden ve sebep sorgularına taşır', async () => {
    const send = vi.fn().mockReturnValue(of([]));
    const controller = new FailureCodesController({
      send,
    } as unknown as WorkforceClient);
    await firstValueFrom(
      controller.reasons({ flexible: true, resolutionCode: 'CZM-02' }),
    );
    await firstValueFrom(
      controller.causes({ flexible: true, resolutionCode: 'CZM-02' }),
    );
    for (const [, payload] of send.mock.calls)
      expect(payload.options).toMatchObject({
        flexible: true,
        resolutionCode: 'CZM-02',
      });
  });

  it('çözüm listesinin tüm üst seçimlerini workforce servisine taşır', async () => {
    const send = vi.fn().mockReturnValue(of({ data: [], total: 0 }));
    const controller = new FailureCodesController({
      send,
    } as unknown as WorkforceClient);
    await firstValueFrom(
      controller.resolutions({
        reasonCode: 'ARZ-01',
        causeCode: 'SBP-01',
        rootCauseCode: 'KNK-01',
      }),
    );
    expect(send).toHaveBeenCalledWith(
      'listWorkOrderCodes',
      expect.objectContaining({
        field: 'resolutionCode',
        options: expect.objectContaining({
          reasonCode: 'ARZ-01',
          causeCode: 'SBP-01',
          rootCauseCode: 'KNK-01',
        }),
      }),
    );
  });

  it('dört HTTP yolu doğru alan ve üst kodu workforce servisine iletir', async () => {
    const send = vi.fn().mockReturnValue(of([]));
    const controller = new FailureCodesController({
      send,
    } as unknown as WorkforceClient);
    await firstValueFrom(controller.reasons());
    await firstValueFrom(controller.causes({ parentId: 'ARZ-01' }));
    await firstValueFrom(controller.roots({ parentId: 'SBP-01' }));
    await firstValueFrom(controller.resolutions({ parentId: 'KNK-02' }));
    expect(send.mock.calls).toEqual([
      ['listWorkOrderCodes', { field: 'reasonCode', parentId: undefined }],
      [
        'listWorkOrderCodes',
        {
          field: 'causeCode',
          parentId: 'ARZ-01',
          options: { search: undefined, page: undefined, limit: undefined },
        },
      ],
      [
        'listWorkOrderCodes',
        {
          field: 'rootCauseCode',
          parentId: 'SBP-01',
          options: { search: undefined, page: undefined, limit: undefined },
        },
      ],
      [
        'listWorkOrderCodes',
        {
          field: 'resolutionCode',
          parentId: 'KNK-02',
          options: { search: undefined, page: undefined, limit: undefined },
        },
      ],
    ]);
  });
  it('sayfa, limit ve arama DTO üzerinden doğrulanır', () => {
    const query = plainToInstance(ParentCodeQuery, {
      parentId: 'ARZ-01',
      page: '2',
      limit: '40',
      search: 'Kablo',
    });
    expect(validateSync(query)).toHaveLength(0);
    expect(query.page).toBe(2);
    expect(
      validateSync(
        plainToInstance(ParentCodeQuery, { parentId: 'ARZ-01', limit: 101 }),
      ).length,
    ).toBeGreaterThan(0);
    expect(
      validateSync(
        plainToInstance(ParentCodeQuery, { parentId: 'ARZ-01', page: 0 }),
      ).length,
    ).toBeGreaterThan(0);
  });
  it('okuma yetkisi üç oturum rolüne açıktır ve servis hatası gizlenmez', async () => {
    expect(Reflect.getMetadata(ROLES_KEY, FailureCodesController)).toEqual([
      AccountRole.ADMIN,
      AccountRole.PLANNER,
      AccountRole.VIEWER,
    ]);
    const error = new Error('service unavailable');
    const controller = new FailureCodesController({
      send: () => throwError(() => error),
    } as unknown as WorkforceClient);
    await expect(firstValueFrom(controller.reasons())).rejects.toBe(error);
  });
  it('mapping aramasını yalnız aktif kayıt sorgusuna iletir', async () => {
    const send = vi.fn().mockReturnValue(of([])),
      controller = new FailureCodesController({
        send,
      } as unknown as WorkforceClient);
    await firstValueFrom(
      controller.byMappingCode({ mappingCode: 'OMS_01', field: 'causeCode' }),
    );
    expect(send).toHaveBeenCalledWith('findActiveCodeByMappingCode', {
      mappingCode: 'OMS_01',
      field: 'causeCode',
    });
  });
  it('dört PATCH ucu doğru koleksiyonu ve yalnız izinli alanları taşır', async () => {
    const send = vi.fn().mockReturnValue(of({})),
      controller = new FailureCodesController({
        send,
      } as unknown as WorkforceClient);
    const body = {
      expectedRevision: 1,
      mapping_code: 'OMS_01',
      is_active: false,
      name: 'Yeni',
    };
    await firstValueFrom(controller.updateReason(101, body));
    await firstValueFrom(controller.updateCause(102, body));
    await firstValueFrom(controller.updateRootCause(103, body));
    await firstValueFrom(controller.updateResolution(104, body));
    expect(
      send.mock.calls.map(([pattern, args]) => {
        const { field, id } = args as { field: string; id: number };
        return { pattern, field, id };
      }),
    ).toEqual([
      { pattern: 'updateWorkOrderCode', field: 'reasonCode', id: 101 },
      { pattern: 'updateWorkOrderCode', field: 'causeCode', id: 102 },
      { pattern: 'updateWorkOrderCode', field: 'rootCauseCode', id: 103 },
      { pattern: 'updateWorkOrderCode', field: 'resolutionCode', id: 104 },
    ]);
    expect(send.mock.calls[0][1]).toMatchObject({
      expectedRevision: 1,
      patch: { name: 'Yeni', mappingCode: 'OMS_01', isActive: false },
    });
  });
});
