import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { ValidationPipe } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { firstValueFrom, of } from 'rxjs';
import { LiveController } from './live.controller.js';
import {
  RecordLocationDto,
  LiveLocationsQueryDto,
  NearbyStaffQueryDto,
} from './live.dto.js';
import type { WorkforceClient } from '../common/clients/workforce-client.js';
import { ROLES_KEY } from '../common/decorators/roles.decorator.js';
import { AccountRole } from '../accounts/account-role.js';
describe('MWFM-55 HTTP contract', () => {
  it('restricts sending to admin and allows all roles to read', () => {
    expect(
      Reflect.getMetadata(
        ROLES_KEY,
        Object.getOwnPropertyDescriptor(LiveController.prototype, 'record')!
          .value,
      ),
    ).toEqual([AccountRole.ADMIN]);
    for (const method of ['locations', 'nearby'] as const)
      expect(
        Reflect.getMetadata(ROLES_KEY, LiveController.prototype[method]),
      ).toEqual([AccountRole.ADMIN, AccountRole.PLANNER, AccountRole.VIEWER]);
  });
  it('preserves IDs, query and concrete TCP acknowledgement', async () => {
    const send = vi.fn().mockReturnValue(of({ updated: false }));
    const c = new LiveController({ send } as unknown as WorkforceClient);
    const dto = { lat: 41, lng: 29, recordedAt: '2026-12-09T10:00:00Z' };
    expect(await firstValueFrom(c.record(7, dto))).toEqual({ updated: false });
    await firstValueFrom(c.locations({ teamId: 8 }));
    await firstValueFrom(c.nearby(9, { radius: 1000 }));
    expect(send.mock.calls).toEqual([
      ['recordStaffLocation', { ...dto, userId: 7 }],
      ['listLiveLocations', { teamId: 8 }],
      ['nearbyStaff', { orderId: 9, radius: 1000 }],
    ]);
  });
  it('returns HTTP 400 for reversed coordinates without exposing values', async () => {
    const pipe = new ValidationPipe({ transform: true, whitelist: true });
    await expect(
      pipe.transform(
        { lat: 29, lng: 41, recordedAt: '2026-12-09T10:00:00Z' },
        { type: 'body', metatype: RecordLocationDto },
      ),
    ).rejects.toMatchObject({ status: 400 });
  });
  it.each(['not-a-date', '2026-02-30T10:00:00Z', '2026-12-09T10:00:00'])(
    'rejects invalid dates %s',
    async (recordedAt) => {
      expect(
        (
          await validate(
            plainToInstance(RecordLocationDto, {
              lat: 41,
              lng: 29,
              recordedAt,
            }),
          )
        ).length,
      ).toBeGreaterThan(0);
    },
  );
  it.each([
    '2026-12-09T10:00:00.1234567Z',
    '2026-12-09T13:00:00.1234567+03:00',
    '2026-12-09T10:00:00.123Z',
  ])(
    'accepts PowerShell and millisecond ISO timestamps: %s',
    async (recordedAt) => {
      const pipe = new ValidationPipe({ transform: true, whitelist: true });
      const value = await pipe.transform(
        { lat: 41, lng: 29, recordedAt },
        { type: 'body', metatype: RecordLocationDto },
      );
      expect(value.recordedAt).toBe(recordedAt);
    },
  );
  it('coerces numeric query strings and defaults radius', async () => {
    const team = plainToInstance(LiveLocationsQueryDto, { teamId: '7' });
    expect(await validate(team)).toEqual([]);
    expect(team.teamId).toBe(7);
    const radius = plainToInstance(NearbyStaffQueryDto, {});
    expect(radius.radius).toBe(5000);
    expect(
      (await validate(plainToInstance(NearbyStaffQueryDto, { radius: '0' })))
        .length,
    ).toBeGreaterThan(0);
    expect(
      (
        await validate(
          plainToInstance(LiveLocationsQueryDto, { teamId: '1 OR 1=1' }),
        )
      ).length,
    ).toBeGreaterThan(0);
  });
});
