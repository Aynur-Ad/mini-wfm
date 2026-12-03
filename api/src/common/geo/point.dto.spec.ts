import 'reflect-metadata';
import { ValidationPipe, BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CreateWorkOrderDto } from '../../work-orders/dto/create-work-order.dto.js';
import { UpdateWorkOrderDto } from '../../work-orders/dto/update-work-order.dto.js';

const pipe = new ValidationPipe({ transform: true, whitelist: true });
const create = { title: 'Konum testi', dueAt: '2099-01-01T12:00:00Z' };
const transform = (body: object, patch: boolean) =>
  pipe.transform(patch ? { version: 1, ...body } : { ...create, ...body }, {
    type: 'body',
    metatype: patch ? UpdateWorkOrderDto : CreateWorkOrderDto,
  });

describe.each([false, true])('Konum doğrulaması; PATCH=%s', (patch) => {
  it.each([
    { lat: 41.037, lng: 28.9857 },
    { lat: 42.2, lng: 44.9 },
    { lat: 35.8, lng: 25.6 },
    { lat: 41.12345678, lng: 29 },
    null,
  ])('geçerli veya temizlenebilir konum: %j', async (location) => {
    await expect(transform({ location }, patch)).resolves.toMatchObject({
      location,
    });
  });
  it.each([
    { lat: 28.9857, lng: 41.037 },
    { lat: 42.2000001, lng: 29 },
    { lat: 41, lng: 44.9000001 },
    { lat: 91, lng: 181 },
    { lat: '41', lng: 29 },
    { lat: 41 },
    {},
    [],
    42,
    '41,29',
  ])('geçersiz konum 400: %j', async (location) => {
    await expect(transform({ location }, patch)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
  it('ters koordinat için planın hata mesajını döner', async () => {
    try {
      await transform({ location: { lat: 28.9857, lng: 41.037 } }, patch);
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      expect(
        JSON.stringify((error as BadRequestException).getResponse()),
      ).toContain('Konum Türkiye sınırları dışında');
      return;
    }
    throw new Error('Ters koordinat kabul edildi');
  });
  it('adres 300 karakter veya null olabilir; uzun ve metin olmayan adres reddedilir', async () => {
    await expect(
      transform({ address: 'a'.repeat(300) }, patch),
    ).resolves.toBeDefined();
    await expect(transform({ address: null }, patch)).resolves.toBeDefined();
    await expect(
      transform({ address: 'a'.repeat(301) }, patch),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(transform({ address: 42 }, patch)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
