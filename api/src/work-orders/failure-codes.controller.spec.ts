import 'reflect-metadata';
import { firstValueFrom, of, throwError } from 'rxjs';
import { describe, it, expect, vi } from 'vitest';
import { FailureCodesController } from './failure-codes.controller.js';
import type { WorkforceClient } from '../common/clients/workforce-client.js';
import { ROLES_KEY } from '../common/decorators/roles.decorator.js';
import { AccountRole } from '../accounts/account-role.js';
describe('FailureCodesController', () => {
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
      ['findFailureCodes', { field: 'reasonCode', parentId: undefined }],
      ['findFailureCodes', { field: 'causeCode', parentId: 'ARZ-01' }],
      ['findFailureCodes', { field: 'rootCauseCode', parentId: 'SBP-01' }],
      ['findFailureCodes', { field: 'resolutionCode', parentId: 'KNK-02' }],
    ]);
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
});
