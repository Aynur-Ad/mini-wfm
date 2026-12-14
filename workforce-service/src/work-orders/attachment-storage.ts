import { Injectable } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import type { Environment } from '../config/environment.js';
@Injectable()
export class AttachmentStorage implements OnModuleInit {
  private readonly directory: string;
  constructor(config: ConfigService<Environment, true>) {
    this.directory = resolve(
      config.getOrThrow('ATTACHMENT_DIRECTORY', { infer: true }),
    );
  }
  async onModuleInit() {
    await mkdir(this.directory, { recursive: true });
  }
  private path(name: string) {
    if (
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
        name,
      )
    )
      throw new Error('Geçersiz saklama adı');
    return join(this.directory, name);
  }
  async write(name: string, bytes: Buffer) {
    await writeFile(this.path(name), bytes, { flag: 'wx', mode: 0o600 });
  }
  async read(name: string) {
    return readFile(this.path(name));
  }
  async remove(name: string) {
    await unlink(this.path(name));
  }
}
