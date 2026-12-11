import 'reflect-metadata';
import { describe, it, expect } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  CatalogMutationDto,
  UpdateWorkOrderCodeDto,
} from './catalog-mutation.dto.js';
import { FailureCodesController } from './failure-codes.controller.js';
import { ROLES_KEY } from '../common/decorators/roles.decorator.js';
import { AccountRole } from '../accounts/account-role.js';
const valid = {
  kind: 'add',
  expectedRevision: 1,
  field: 'reasonCode',
  parentId: null,
  code: 'ARZ-99',
  description: 'Özel neden',
};
describe('Admin katalog API sözleşmesi', () => {
  it('salt okunur uçlardan farklı olarak yazma ucu yalnız Admin kabul eder', () => {
    expect(
      Reflect.getMetadata(
        ROLES_KEY,
        Object.getOwnPropertyDescriptor(
          FailureCodesController.prototype,
          'mutate',
        )!.value,
      ),
    ).toEqual([AccountRole.ADMIN]);
    expect(Reflect.getMetadata(ROLES_KEY, FailureCodesController)).toContain(
      AccountRole.VIEWER,
    );
  });
  it('altı karakterli özel kod ve açık null üst kodu kabul eder', async () => {
    expect(await validate(plainToInstance(CatalogMutationDto, valid))).toEqual(
      [],
    );
  });
  it.each([
    { expectedRevision: 0 },
    { code: 'ARZ-999' },
    { field: 'other' },
    { kind: 'sql' },
    { description: null },
    { parentId: undefined },
  ])('geçersiz girdi: %o', async (patch) => {
    expect(
      (
        await validate(
          plainToInstance(CatalogMutationDto, { ...valid, ...patch }),
        )
      ).length,
    ).toBeGreaterThan(0);
  });
  it('mapping kodunu normalize eder; nullable alan ve boolean durumu doğrular', async () => {
    const dto = plainToInstance(CatalogMutationDto, {
      ...valid,
      mappingCode: '  oms_test  ',
      isActive: false,
    });
    expect(await validate(dto)).toHaveLength(0);
    expect(dto.mappingCode).toBe('OMS_TEST');
    expect(dto.isActive).toBe(false);
    for (const patch of [
      { mappingCode: 'X'.repeat(101) },
      { isActive: 'false' },
      { isActive: null },
    ])
      expect(
        (
          await validate(
            plainToInstance(CatalogMutationDto, { ...valid, ...patch }),
          )
        ).length,
      ).toBeGreaterThan(0);
    expect(
      await validate(
        plainToInstance(CatalogMutationDto, {
          kind: 'edit',
          id: 'ARZ-01',
          expectedRevision: 1,
          mappingCode: null,
        }),
      ),
    ).toHaveLength(0);
  });
  it('PATCH alanları whitelist ile aktör ve zaman sahteciliğini dışarıda bırakır', async () => {
    const dto = plainToInstance(UpdateWorkOrderCodeDto, {
      expectedRevision: 1,
      mapping_code: ' sap_01 ',
      is_active: false,
      updated_by: 'spoof',
      updated_at: '2000-01-01',
    });
    expect(await validate(dto, { whitelist: true })).toHaveLength(0);
    expect(dto.mapping_code).toBe('SAP_01');
    expect(dto).not.toHaveProperty('updated_by');
    expect(dto).not.toHaveProperty('updated_at');
  });
});
