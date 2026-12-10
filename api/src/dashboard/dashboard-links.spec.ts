import 'reflect-metadata';
import { expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { QueryWorkOrdersDto } from '../work-orders/dto/query-work-orders.dto.js';
it.each([
  '2026-12-15',
  '2026-02-30',
  "2026-12-15' OR 1=1",
  '2026-12-15T10:00:00Z',
])('tamamlanma tarihi doğrulama %s', async (completedOn) => {
  const errors = await validate(
    plainToInstance(QueryWorkOrdersDto, { completedOn }),
  );
  expect(errors.length === 0).toBe(completedOn === '2026-12-15');
});
