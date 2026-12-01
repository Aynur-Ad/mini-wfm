import { describe, expect, it } from 'vitest';
import { runInNewContext } from 'node:vm';
import { readFileSync } from 'node:fs';
import { failureCatalogV2 } from './data/failure-catalog-v2.js';
import {
  CODE_FIELDS,
  faultCodeError,
  faultCodeUpdateError,
  findFailureCodes,
} from './fault-codes.js';
const valid = {
  faultCodeVersion: 'edas-v2',
  reasonCode: 'ARZ-01',
  causeCode: 'SBP-01',
  rootCauseCode: 'KNK-02',
  resolutionCode: 'CZM-02',
};
describe('Sürümlü arıza kataloğu', () => {
  it('232 benzersiz ve altı karakterli kod; her neden 4 sebep, her sebep 3 kök, her kök en az bir çözüm içerir', () => {
    expect(failureCatalogV2).toHaveLength(232);
    expect(new Set(failureCatalogV2.map((x) => x.id)).size).toBe(232);
    for (const item of failureCatalogV2) {
      expect(item.id).toHaveLength(6);
      const index = CODE_FIELDS.indexOf(item.field);
      if (index)
        expect(
          failureCatalogV2.some(
            (parent) =>
              parent.field === CODE_FIELDS[index - 1] &&
              parent.id === item.parentId,
          ),
        ).toBe(true);
      if (index < 3)
        expect(
          failureCatalogV2.filter((child) => child.parentId === item.id),
        ).toHaveLength([4, 3, 1][index]);
    }
  });
  it('UI ve kayıt doğrulama aynı veriyi kullanır', () => {
    const web = readFileSync('../web/src/data/failure-catalog-v2.ts', 'utf8');
    const literal = web
      .slice(
        web.indexOf('export const failureCatalogV2 =') +
          'export const failureCatalogV2 ='.length,
      )
      .replace(/as const;\s*$/, '');
    expect(runInNewContext(literal)).toEqual(failureCatalogV2);
  });
  it('yalnız ilgili çocukları döndürür ve bilinmeyen üst kodu reddeder', () => {
    expect(findFailureCodes('reasonCode')).toHaveLength(8);
    expect(
      findFailureCodes('causeCode', 'ARZ-01').every(
        (x) => x.parentId === 'ARZ-01',
      ),
    ).toBe(true);
    expect(() => findFailureCodes('causeCode', 'SBP-01')).toThrow();
  });
  it('tam zinciri ve kısmi üst zinciri kabul eder', () => {
    expect(faultCodeError(valid)).toBeNull();
    expect(
      faultCodeError({ faultCodeVersion: 'edas-v2', reasonCode: 'ARZ-08' }),
    ).toBeNull();
    expect(faultCodeError({ faultCodeVersion: 'edas-v2' })).toBeNull();
  });
  it.each([
    { reasonCode: 'ARZ-02' },
    { causeCode: 'SBP-02' },
    { rootCauseCode: 'KNK-03' },
    { resolutionCode: 'CZM-03' },
    { reasonCode: null },
    { faultCodeVersion: null },
  ])('tutarsız zinciri reddeder: %o', (patch) => {
    expect(faultCodeError({ ...valid, ...patch })).toBeTruthy();
  });
  it('eski kod anlamlarını ve tarihsel serbest kombinasyonları korur', () => {
    expect(
      faultCodeError({
        reasonCode: 'ARZ-02',
        causeCode: 'SBP-04',
        rootCauseCode: 'KNK-02',
        resolutionCode: 'CZM-05',
      }),
    ).toBeNull();
    expect(faultCodeError({ reasonCode: 'ARZ-08' })).toBeTruthy();
  });
  it('üst değişikliği eski alt seçimlerle birleştirildiğinde reddeder, null sıfırlamayı kabul eder', () => {
    expect(faultCodeUpdateError(valid, { reasonCode: undefined })).toBeNull();
    expect(faultCodeUpdateError(valid, { reasonCode: 'ARZ-02' })).toBeTruthy();
    expect(
      faultCodeUpdateError(valid, {
        reasonCode: 'ARZ-02',
        causeCode: null,
        rootCauseCode: null,
        resolutionCode: null,
      }),
    ).toBeNull();
  });
  it('sürüm değişimi dört açık alan ister; eskiye dönüş ve eski katalogda yeni seçim reddedilir', () => {
    expect(
      faultCodeUpdateError(
        { reasonCode: 'ARZ-02' },
        { faultCodeVersion: 'edas-v2' },
      ),
    ).toBeTruthy();
    expect(faultCodeUpdateError({ reasonCode: 'ARZ-02' }, valid)).toBeNull();
    expect(
      faultCodeUpdateError(valid, { faultCodeVersion: 'legacy-v1' }),
    ).toBeTruthy();
    expect(
      faultCodeUpdateError({ reasonCode: 'ARZ-02' }, { reasonCode: 'ARZ-03' }),
    ).toBeTruthy();
    expect(
      faultCodeUpdateError({ reasonCode: 'ARZ-02' }, { reasonCode: null }),
    ).toBeNull();
  });
});
