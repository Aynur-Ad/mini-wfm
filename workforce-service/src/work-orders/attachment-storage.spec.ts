import { afterEach, describe, it, expect } from 'vitest';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { AttachmentStorage } from './attachment-storage.js';
let directory: string;
afterEach(async () => {
  if (directory) await rm(directory, { recursive: true, force: true });
});
describe('gerçek disk', () => {
  it('klasör açar, UUID yazar/okur/siler; yol geçişi reddedilir', async () => {
    directory = await mkdtemp(join(tmpdir(), 'mwfm-attachment-'));
    const storage = new AttachmentStorage(
      new ConfigService({ ATTACHMENT_DIRECTORY: join(directory, 'files') }),
    );
    await storage.onModuleInit();
    const name = '123e4567-e89b-42d3-a456-426614174000';
    await storage.write(name, Buffer.from('test'));
    expect((await storage.read(name)).toString()).toBe('test');
    await expect(
      storage.write('../../escape', Buffer.from('x')),
    ).rejects.toThrow();
    expect(await readdir(join(directory, 'files'))).toEqual([name]);
    await storage.remove(name);
    expect(await readdir(join(directory, 'files'))).toEqual([]);
  });
});
