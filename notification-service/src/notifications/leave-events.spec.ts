import { it, expect, vi } from 'vitest';
import type { DataSource } from 'typeorm';
import type { RmqContext } from '@nestjs/microservices';
import {
  LeaveEventsController,
  readLeaveEvent,
} from './leave-events.controller.js';
const event = {
  eventId: '123e4567-e89b-42d3-a456-426614174000',
  correlationId: 'leave-test',
  entityId: 1,
  recipientAccountIds: [1, 1, 2],
  title: 'Yeni izin talebi',
  body: 'Ayşe Yılmaz, 3,5 iş günü',
  occurredAt: '2026-12-14T10:00:00Z',
};
it('geçersiz alıcıyı reddeder', () =>
  expect(() =>
    readLeaveEvent({ ...event, recipientAccountIds: [0] }),
  ).toThrow());
it('alıcılar tekil; tekrar teslim çoğaltmaz; commit sonrası ACK', async () => {
  let committed = false;
  const query = vi.fn().mockResolvedValue([{}]);
  const source = {
    transaction: async (fn: (m: { query: typeof query }) => unknown) => {
      await fn({ query });
      committed = true;
    },
  };
  const ack = vi.fn(() => expect(committed).toBe(true)),
    nack = vi.fn();
  const context = {
    getChannelRef: () => ({ ack, nack }),
    getMessage: () => ({}),
  } as unknown as RmqContext;
  const controller = new LeaveEventsController(source as unknown as DataSource);
  await controller.consume('leaveRequested', event, context);
  expect(query).toHaveBeenCalledTimes(3);
  query.mockResolvedValue([]);
  await controller.consume('leaveRequested', event, context);
  expect(query).toHaveBeenCalledTimes(4);
  expect(ack).toHaveBeenCalledTimes(2);
  expect(nack).not.toHaveBeenCalled();
});
