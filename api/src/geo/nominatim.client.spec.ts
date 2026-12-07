import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { Environment } from '../config/environment.js';
import { NominatimClient } from './nominatim.client.js';

const row = {
  display_name: 'Taksim, İstanbul',
  lat: '41.03700004',
  lon: '28.98570004',
};
const config = {
  get: (key: string) =>
    ({
      NOMINATIM_URL: 'https://nominatim.openstreetmap.org/search',
      NOMINATIM_USER_AGENT: 'Ekipera-MiniWFM/1.0',
    })[key],
} as unknown as ConfigService<Environment, true>;
const reply = (body: unknown, ok = true) =>
  ({ ok, json: async () => body }) as Response;
const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-07T09:00:00Z'));
  fetchMock.mockReset().mockResolvedValue(reply([row]));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Nominatim istemcisi — ağ yerine mock', () => {
  it('yalnız Türkiye, en fazla 5 sonuç, uygulama User-Agent ve lat/lng dönüşümü', async () => {
    const client = new NominatimClient(config);
    const result = await client.search('taksim & countrycodes=de');
    expect(result).toEqual([
      { label: row.display_name, location: { lat: 41.037, lng: 28.9857 } },
    ]);
    const [url, options] = fetchMock.mock.calls[0];
    if (!(url instanceof URL)) throw new TypeError('URL bekleniyordu');
    const parsed = url;
    expect(parsed.searchParams.get('q')).toBe('taksim & countrycodes=de');
    expect(parsed.searchParams.get('countrycodes')).toBe('tr');
    expect(parsed.searchParams.get('limit')).toBe('5');
    expect(parsed.searchParams.get('format')).toBe('jsonv2');
    expect(options?.headers).toMatchObject({
      'User-Agent': 'Ekipera-MiniWFM/1.0',
    });
    expect(options?.redirect).toBe('error');
  });
  it('eşzamanlı farklı aramalar arasında en az 1000 ms vardır', async () => {
    const starts: number[] = [];
    fetchMock.mockImplementation(async () => {
      starts.push(Date.now());
      return reply([row]);
    });
    const client = new NominatimClient(config);
    const requests = [
      client.search('taksim'),
      client.search('kadıköy'),
      client.search('kırıkkale'),
    ];
    await vi.advanceTimersByTimeAsync(0);
    expect(starts).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(999);
    expect(starts).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(starts).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1000);
    await Promise.all(requests);
    expect(starts).toHaveLength(3);
    expect(starts[1] - starts[0]).toBeGreaterThanOrEqual(1000);
    expect(starts[2] - starts[1]).toBeGreaterThanOrEqual(1000);
  });
  it('yanıtsız fetch 5 saniyede iptal edilip 503 olur', async () => {
    fetchMock.mockReturnValue(new Promise(() => undefined));
    const client = new NominatimClient(config);
    const result = expect(client.search('taksim')).rejects.toMatchObject({
      status: 503,
    });
    await vi.advanceTimersByTimeAsync(0);
    const signal = fetchMock.mock.calls[0][1]?.signal;
    await vi.advanceTimersByTimeAsync(5000);
    await result;
    expect(signal?.aborted).toBe(true);
  });
  it('HTTP başlıkları gelse de yanıt gövdesi 5 saniyede bitmezse 503 olur', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: () => new Promise(() => undefined),
    } as unknown as Response);
    const client = new NominatimClient(config);
    const result = expect(client.search('taksim')).rejects.toMatchObject({
      status: 503,
    });
    await vi.advanceTimersByTimeAsync(5000);
    await result;
  });
  it('HTTP hatasından sonra sıra çalışmaya devam eder; hata boş sonuca çevrilmez', async () => {
    fetchMock.mockResolvedValueOnce(reply({ error: 'unavailable' }, false));
    const client = new NominatimClient(config);
    await expect(client.search('taksim')).rejects.toMatchObject({
      status: 503,
    });
    const next = client.search('kadıköy');
    await vi.advanceTimersByTimeAsync(1000);
    expect(await next).toHaveLength(1);
  });
  it('ağ hatası 503 olur', async () => {
    fetchMock.mockRejectedValue(new Error('network error'));
    await expect(
      new NominatimClient(config).search('taksim'),
    ).rejects.toMatchObject({ status: 503 });
  });
  it.each(
    [
      {},
      null,
      [null],
      [{ ...row, lat: 'NaN' }],
      [{ ...row, lon: '45' }],
      [{ ...row, display_name: '' }],
      [{ ...row, lat: '' }],
      [{ ...row, lat: '42.2000004' }],
    ].map((body) => [body]),
  )('bozuk sağlayıcı yanıtı reddedilir: %j', async (body) => {
    fetchMock.mockResolvedValue(reply(body));
    await expect(
      new NominatimClient(config).search('taksim'),
    ).rejects.toMatchObject({ status: 503 });
  });
  it('boş yanıt ve beş sonuç sınırı korunur', async () => {
    fetchMock.mockResolvedValueOnce(reply([]));
    const client = new NominatimClient(config);
    expect(await client.search('bulunmayan adres')).toEqual([]);
    fetchMock.mockResolvedValueOnce(
      reply(Array.from({ length: 6 }, () => row)),
    );
    const next = client.search('taksim');
    await vi.advanceTimersByTimeAsync(1000);
    expect(await next).toHaveLength(5);
  });
});
