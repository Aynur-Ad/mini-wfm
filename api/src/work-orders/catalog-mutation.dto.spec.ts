import 'reflect-metadata';
import { describe, it, expect } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CatalogMutationDto } from './catalog-mutation.dto.js';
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
});
