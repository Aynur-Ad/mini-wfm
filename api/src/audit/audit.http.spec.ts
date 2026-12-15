import 'reflect-metadata';
import { beforeAll, afterAll, beforeEach, it, expect, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { of } from 'rxjs';
import request from 'supertest';
import type { Server } from 'node:http';
import type { Response, NextFunction } from 'express';
import type { AuthenticatedRequest } from '../auth/auth-user.js';
import { AppController } from '../app.controller.js';
import { AppService } from '../app.service.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { AccountRole } from '../accounts/account-role.js';
let app: INestApplication,
  server: Server,
  role = AccountRole.ADMIN;
const client = {
  send: vi.fn(() => of({ data: [], total: 0, page: 1, limit: 20 })),
};
beforeAll(async () => {
  const module = await Test.createTestingModule({
    controllers: [AppController],
    providers: [
      {
        provide: AppService,
        useValue: { getHealth: () => of({ status: 'ok' }) },
      },
      { provide: 'WORKFORCE_SERVICE', useValue: client },
    ],
  }).compile();
  app = module.createNestApplication();
  app.setGlobalPrefix('api');
  app.use((req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    req.user = { id: 1, username: 'admin', role };
    next();
  });
  app.useGlobalGuards(new RolesGuard(new Reflector()));
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );
  await app.init();
  server = app.getHttpServer() as Server;
});
afterAll(async () => {
  await app?.close();
});
beforeEach(() => {
  role = AccountRole.ADMIN;
  client.send.mockClear();
});
it.each([AccountRole.PLANNER, AccountRole.VIEWER])(
  'only admin can list logs: %s',
  async (value) => {
    role = value;
    await request(server).get('/api/audit-logs').expect(403);
    expect(client.send).not.toHaveBeenCalled();
  },
);
it('admin gets validated pagination and filters', async () => {
  await request(server)
    .get(
      '/api/audit-logs?entityType=work_order_comment&entityId=7&actorId=1&page=2',
    )
    .expect(200);
  expect(client.send).toHaveBeenCalledWith(
    'listAuditLogs',
    expect.objectContaining({
      entityType: 'work_order_comment',
      entityId: '7',
      actorId: 1,
      page: 2,
      limit: 20,
    }),
  );
});
it.each(['limit=1000', 'entityType=bad%27', 'action=DROP'])(
  'invalid query is400: %s',
  async (query) => {
    await request(server)
      .get('/api/audit-logs?' + query)
      .expect(400);
    expect(client.send).not.toHaveBeenCalled();
  },
);
