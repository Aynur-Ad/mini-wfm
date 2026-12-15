import { describe, it, expect, vi } from 'vitest';
import { DataSource } from 'typeorm';
import { AttachmentsService } from './attachments.service.js';
import type { AttachmentStorage } from './attachment-storage.js';
import { AccountRole } from '../accounts/account-role.js';
import { requestContext } from '../common/logging/request-context.js';
const actor = { id: 1, username: 'planner', role: AccountRole.PLANNER };
const data = {
  workOrderId: 2,
  originalName: '../../etc/passwd.png',
  mimeType: 'image/png',
  content: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString('base64'),
};
const run = <T>(f: () => T) =>
  requestContext.run({ actor, correlationId: 'test' }, f);
function setup(count = 0) {
  let committed = false;
  const repo = {
    countBy: vi.fn(async () => count),
    create: vi.fn((v) => v),
    save: vi.fn(async (v) => ({ ...v, id: 8, createdAt: new Date() })),
    findOne: vi.fn(async () => ({
      id: 8,
      workOrderId: 2,
      uploadedById: 1,
      storedName: '123e4567-e89b-42d3-a456-426614174000',
    })),
    delete: vi.fn(async () => {}),
  };
  const source = {
    transaction: vi.fn(async (fn: (m: unknown) => unknown) => {
      const result = await fn({
        getRepository: (entity: { name: string }) =>
          entity.name === 'WorkOrder'
            ? { findOne: vi.fn(async () => ({ id: 2 })) }
            : repo,
      });
      committed = true;
      return result;
    }),
  };
  const storage = {
    write: vi
      .fn<(name: string, bytes: Buffer) => Promise<void>>()
      .mockResolvedValue(),
    remove: vi.fn(async () => {}),
    read: vi.fn(),
  };
  return {
    repo,
    source,
    storage,
    committed: () => committed,
    service: new AttachmentsService(
      source as unknown as DataSource,
      storage as unknown as AttachmentStorage,
    ),
  };
}
describe('MWFM-62 disk ve DB tutarlılığı', () => {
  it('eski bozuk isim liste ve indirme yanıtında düzelir; DB adı değiştirilmez', async () => {
    const name = 'Ekran görüntüsü.png',
      originalName = Buffer.from(name).toString('latin1');
    const row = {
      id: 8,
      workOrderId: 2,
      uploadedById: 1,
      originalName,
      storedName: '123e4567-e89b-42d3-a456-426614174000',
      mimeType: 'image/png',
      sizeBytes: 8,
      createdAt: new Date(),
    };
    const source = {
      getRepository: vi.fn((entity: { name: string }) =>
        entity.name === 'WorkOrder'
          ? { existsBy: async () => true }
          : { find: async () => [row], findOneBy: async () => row },
      ),
    };
    const storage = { read: vi.fn(async () => Buffer.from('PNG')) };
    const service = new AttachmentsService(
      source as unknown as DataSource,
      storage as unknown as AttachmentStorage,
    );
    expect((await service.list(2))[0].originalName).toBe(name);
    expect((await service.download(2, 8)).originalName).toBe(name);
    expect(row.originalName).toBe(originalName);
  });
  it('yeni kayıtta düzeltilmiş UTF-8 adı saklanır', async () => {
    const s = setup(),
      name = 'Ekran görüntüsü.png';
    await run(() =>
      s.service.create({
        ...data,
        originalName: Buffer.from(name).toString('latin1'),
      }),
    );
    expect(s.repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ originalName: name }),
    );
  });
  it('kullanıcı adı diske gitmez; UUID ile yazılır', async () => {
    const s = setup();
    await run(() => s.service.create(data));
    expect(s.storage.write).toHaveBeenCalledWith(
      expect.stringMatching(/^[a-f0-9-]{36}$/),
      Buffer.from(data.content, 'base64'),
    );
    expect(s.repo.save).toHaveBeenCalledWith(
      expect.objectContaining({ originalName: data.originalName }),
    );
  });
  it('kayıt başarısızsa yazılan dosya silinir', async () => {
    const s = setup();
    s.repo.save.mockRejectedValue(new Error('db failed'));
    await expect(run(() => s.service.create(data))).rejects.toThrow(
      'db failed',
    );
    expect(s.storage.remove).toHaveBeenCalledWith(
      s.storage.write.mock.calls[0][0],
    );
  });
  it('commit başarısızsa da dosya silinir', async () => {
    const s = setup();
    const original = s.source.transaction;
    s.source.transaction = vi.fn(async (fn) => {
      await original(fn);
      throw new Error('commit failed');
    });
    await expect(run(() => s.service.create(data))).rejects.toThrow(
      'commit failed',
    );
    expect(s.storage.remove).toHaveBeenCalledOnce();
  });
  it('11. dosya 409; diske yazılmaz', async () => {
    const s = setup(10);
    await expect(run(() => s.service.create(data))).rejects.toMatchObject({
      error: { statusCode: 409 },
    });
    expect(s.storage.write).not.toHaveBeenCalled();
  });
  it('silme önce commit sonra disk; disk hatası başarıyı bozmaz', async () => {
    const s = setup();
    s.storage.remove.mockImplementation(async () => {
      expect(s.committed()).toBe(true);
      throw new Error('disk failed');
    });
    await expect(run(() => s.service.remove(2, 8))).resolves.toBeNull();
    expect(s.repo.delete).toHaveBeenCalledWith({ id: 8, workOrderId: 2 });
  });
  it('başkasının eki 403', async () => {
    const s = setup();
    s.repo.findOne.mockResolvedValue({
      id: 8,
      workOrderId: 2,
      uploadedById: 9,
      storedName: '123e4567-e89b-42d3-a456-426614174000',
    });
    await expect(run(() => s.service.remove(2, 8))).rejects.toMatchObject({
      error: { statusCode: 403 },
    });
    expect(s.repo.delete).not.toHaveBeenCalled();
  });
  it('yanlış iş emri 404', async () => {
    const s = setup();
    s.repo.findOne.mockResolvedValue(null as never);
    await expect(run(() => s.service.remove(99, 8))).rejects.toMatchObject({
      error: { statusCode: 404 },
    });
    expect(s.repo.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 8, workOrderId: 99 } }),
    );
  });
  it('viewer yükleyemez', async () => {
    const s = setup();
    await expect(
      requestContext.run(
        {
          actor: { ...actor, role: AccountRole.VIEWER },
          correlationId: 'test',
        },
        () => s.service.create(data),
      ),
    ).rejects.toMatchObject({ error: { statusCode: 403 } });
  });
});
