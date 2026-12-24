import { strict as assert } from 'node:assert';
import { describe, it } from 'vitest';
import { assertDemoTarget, checkedDemoArgs } from './demo-safety.js';

const docker = {
  APP_ENV: 'development',
  DEMO_SEED_ENABLED: 'true',
  NODE_ENV: 'production',
  DB_NAME: 'mini_wfm',
  DB_HOST: 'postgres',
  DB_PORT: '5432',
};

describe('Demo komut koruması', () => {
  it('yerel Docker imajını ve bilgisayardaki geliştirme bağlantısını kabul eder', () => {
    assertDemoTarget(docker);
    for (const host of ['127.0.0.1', 'localhost']) {
      assertDemoTarget({ ...docker, DB_HOST: host, DB_PORT: '5433' });
    }
  });

  it('kapalı, eksik veya farklı ortamda çalışmaz', () => {
    for (const mode of [undefined, '', 'disabled', 'production', 'staging']) {
      assert.throws(() => assertDemoTarget({ ...docker, APP_ENV: mode }));
    }
  });

  it('açık demo izni olmadan geliştirme ortamında da çalışmaz', () => {
    for (const value of [undefined, '', 'false', '1', 'TRUE']) {
      assert.throws(() =>
        assertDemoTarget({ ...docker, DEMO_SEED_ENABLED: value }),
      );
    }
  });

  it('yanlış sunucu, port veya veritabanını reddeder', () => {
    for (const override of [
      { DB_NAME: 'other' },
      { DB_HOST: 'remote.example' },
      { DB_HOST: 'localhost' },
      { DB_PORT: '5433' },
    ]) {
      assert.throws(() => assertDemoTarget({ ...docker, ...override }));
    }
  });

  it('onaysız, tekrarlı ve tek başına onay seçeneklerini reddeder', () => {
    for (const args of [
      ['--reset'],
      ['--confirm-reset'],
      ['--reset', '--reset', '--confirm-reset'],
      ['--reset', '--confirm-reset', '--confirm-reset'],
    ]) {
      assert.throws(() => checkedDemoArgs(args));
    }
  });

  it('onaylanan sıfırlamayı ve normal seçenekleri ayrıştırıcıya iletir', () => {
    assert.deepEqual(
      checkedDemoArgs(['--', '--count', '5', '--reset', '--confirm-reset']),
      ['--count', '5', '--reset'],
    );
    assert.deepEqual(checkedDemoArgs(['--relocate']), ['--relocate']);
    assert.deepEqual(checkedDemoArgs([]), []);
  });
});
