import 'reflect-metadata';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  it,
  expect,
  vi,
} from 'vitest';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { of } from 'rxjs';
import request from 'supertest';
import type { Server } from 'node:http';
import type { Response, NextFunction } from 'express';
import type { AuthenticatedRequest } from '../auth/auth-user.js';
import { AccountRole } from '../accounts/account-role.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { AttachmentsController } from './attachments.controller.js';
import { MAX_ATTACHMENT_BYTES } from './attachment-file.js';
const client = { send: vi.fn(() => of({ id: 1 })) };
let app: INestApplication;
let server: Server;
let role = AccountRole.PLANNER;
describe('MWFM-62 gerçek multipart HTTP', () => {
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AttachmentsController],
      providers: [{ provide: 'WORKFORCE_SERVICE', useValue: client }],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.use((req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
      req.user = { id: 1, username: 'planner', role };
      next();
    });
    app.useGlobalGuards(new RolesGuard(new Reflector()));
    await app.init();
    server = app.getHttpServer() as Server;
  });
  afterAll(async () => {
    await app?.close();
  });
  beforeEach(() => {
    role = AccountRole.PLANNER;
    client.send.mockClear();
  });
  it('Türkçe dosya adı gerçek multipart isteğinden UTF-8 ile TCP mesajına gider', async () => {
    const name = 'Ekran görüntüsü ışık İĞÜŞÖÇ.png';
    await request(server)
      .post('/api/work-orders/2/attachments')
      .attach('file', Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), {
        filename: name,
        contentType: 'image/png',
      })
      .expect(201);
    expect(client.send).toHaveBeenCalledWith(
      'createWorkOrderAttachment',
      expect.objectContaining({ originalName: name }),
    );
  });
  it('tam 5 MB dosyayı kabul eder', async () => {
    const bytes = Buffer.alloc(MAX_ATTACHMENT_BYTES);
    bytes.set([37, 80, 68, 70]);
    await request(server)
      .post('/api/work-orders/2/attachments')
      .attach('file', bytes, {
        filename: 'sinir.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    expect(client.send).toHaveBeenCalledWith(
      'createWorkOrderAttachment',
      expect.objectContaining({ mimeType: 'application/pdf' }),
    );
  });
  it('5 MB üstünde 400 ve plan mesajı', async () => {
    const bytes = Buffer.alloc(MAX_ATTACHMENT_BYTES + 1);
    bytes.set([255, 216, 255]);
    const response = await request(server)
      .post('/api/work-orders/2/attachments')
      .attach('file', bytes, { filename: 'buyuk.jpg' })
      .expect(400);
    expect(response.body.message).toBe('Dosya en fazla 5 MB olabilir');
    expect(client.send).not.toHaveBeenCalled();
  });
  it('MZ içeriği PDF adıyla yüklenemez', async () => {
    const response = await request(server)
      .post('/api/work-orders/2/attachments')
      .attach('file', Buffer.from([77, 90, 0, 0]), {
        filename: 'fatura.pdf',
        contentType: 'application/pdf',
      })
      .expect(400);
    expect(response.body.message).toBe('Desteklenmeyen dosya türü');
  });
  it('PNG uzantılı JPEG içerikten JPEG olur', async () => {
    await request(server)
      .post('/api/work-orders/2/attachments')
      .attach('file', Buffer.from([255, 216, 255, 0]), {
        filename: 'resim.png',
        contentType: 'image/png',
      })
      .expect(201);
    expect(client.send).toHaveBeenCalledWith(
      'createWorkOrderAttachment',
      expect.objectContaining({ mimeType: 'image/jpeg' }),
    );
  });
  it('viewer yükleyemez ve silemez', async () => {
    role = AccountRole.VIEWER;
    await request(server)
      .post('/api/work-orders/2/attachments')
      .attach('file', Buffer.from([37, 80, 68, 70]), { filename: 'f.pdf' })
      .expect(403);
    await request(server)
      .delete('/api/work-orders/2/attachments/1')
      .expect(403);
    expect(client.send).not.toHaveBeenCalled();
  });
  it('file alanı yoksa 400', async () => {
    await request(server).post('/api/work-orders/2/attachments').expect(400);
  });
  it('indirme türü ve güvenli indirme adı kayıttan gelir', async () => {
    client.send.mockReturnValueOnce(
      of({
        content: Buffer.from('%PDF').toString('base64'),
        mimeType: 'application/pdf',
        originalName: 'iş emri.pdf',
      }) as never,
    );
    const response = await request(server)
      .get('/api/work-orders/2/attachments/1/download')
      .expect(200);
    expect(response.headers['content-type']).toContain('application/pdf');
    expect(response.headers['content-disposition']).toContain(
      "filename*=UTF-8''i%C5%9F%20emri.pdf",
    );
  });
});
