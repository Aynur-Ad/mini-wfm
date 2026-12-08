export const FAULT_CODE_VERSIONS = ['legacy-v1', 'edas-v2'] as const;
const codes = (prefix: string, count: number) =>
  Array.from(
    { length: count },
    (_, i) => `${prefix}-${String(i + 1).padStart(2, '0')}`,
  );
export const FAULT_CODE_VALUES = {
  reasonCode: codes('ARZ', 8),
  causeCode: codes('SBP', 32),
  rootCauseCode: codes('KNK', 96),
  resolutionCode: codes('CZM', 96),
};

import { failureCatalogV2 } from './data/failure-catalog-v2.js';
export type FaultCodeField = keyof typeof FAULT_CODE_VALUES;
export type FaultCodeVersion = (typeof FAULT_CODE_VERSIONS)[number];
export type FaultSelection = Partial<Record<FaultCodeField, unknown>> & {
  faultCodeVersion?: unknown;
};
export const LEGACY_VALUES = {
  reasonCode: ['ARZ-01', 'ARZ-02', 'ARZ-03', 'ARZ-04'],
  causeCode: ['SBP-01', 'SBP-02', 'SBP-03', 'SBP-04'],
  rootCauseCode: ['KNK-01', 'KNK-02', 'KNK-03', 'KNK-04'],
  resolutionCode: ['CZM-01', 'CZM-02', 'CZM-03', 'CZM-05'],
};
export const CODE_FIELDS = Object.keys(LEGACY_VALUES) as FaultCodeField[];
export function faultCodeError(
  selection: FaultSelection,
  nodes: readonly {
    id: string;
    field: string;
    parentId: string | null;
    chainValidated?: boolean;
    active?: boolean;
  }[] = failureCatalogV2,
  current?: FaultSelection,
): string | null {
  const version =
    selection.faultCodeVersion === undefined
      ? 'legacy-v1'
      : selection.faultCodeVersion;
  if (!FAULT_CODE_VERSIONS.includes(version as FaultCodeVersion))
    return 'Geçersiz kod kataloğu sürümü';
  for (const [index, field] of CODE_FIELDS.entries()) {
    const value = selection[field];
    if (value === undefined || value === null) continue;
    if (typeof value !== 'string') return `Geçersiz arıza/çözüm kodu: ${field}`;
    if (version === 'legacy-v1') {
      if (!LEGACY_VALUES[field].includes(value))
        return `Geçersiz arıza/çözüm kodu: ${field}`;
    } else {
      const item = nodes.find(
        (item) => item.field === field && item.id === value,
      );
      const parent = index ? selection[CODE_FIELDS[index - 1]] : null;
      if (
        !item ||
        (!item.chainValidated && item.parentId !== parent) ||
        (item.active === false && current?.[field] !== value)
      )
        return `Kod hiyerarşisi geçersiz: ${field}`;
    }
  }
  return null;
}
export function faultCodeUpdateError(
  current: FaultSelection,
  patch: FaultSelection,
  nodes?: readonly {
    id: string;
    field: string;
    parentId: string | null;
    chainValidated?: boolean;
    active?: boolean;
  }[],
): string | null {
  const oldVersion = current.faultCodeVersion ?? 'legacy-v1';
  const version =
    patch.faultCodeVersion === undefined ? oldVersion : patch.faultCodeVersion;
  if (oldVersion === 'edas-v2' && version !== oldVersion)
    return 'Yeni katalogdan eski kataloğa dönüş yapılamaz';
  if (
    oldVersion !== version &&
    CODE_FIELDS.some((field) => patch[field] === undefined)
  )
    return 'Katalog geçişinde dört kod alanı da açıkça gönderilmelidir';
  if (
    oldVersion === 'legacy-v1' &&
    version === oldVersion &&
    CODE_FIELDS.some(
      (field) => patch[field] != null && patch[field] !== current[field],
    )
  )
    return 'Kodları değiştirmek için yeni kataloğa geçiniz';
  return faultCodeError(
    {
      ...current,
      ...Object.fromEntries(
        Object.entries(patch).filter(([, value]) => value !== undefined),
      ),
      faultCodeVersion: version,
    },
    nodes,
    current,
  );
}
// Named checks keep generated migrations limited to this feature.
export function faultCodeCheck(field: FaultCodeField, column: string): string {
  const sqlValues = (values: readonly string[]) =>
    values.map((v) => `'${v}'`).join(', ');
  return `(("fault_code_version" = 'legacy-v1' AND "${column}" IN (${sqlValues(LEGACY_VALUES[field])})) OR ("fault_code_version" = 'edas-v2' AND "${column}" IN (${sqlValues(FAULT_CODE_VALUES[field])})))`;
}
export function findFailureCodes(field: FaultCodeField, parentId?: string) {
  const index = CODE_FIELDS.indexOf(field);
  if (index < 0) throw new Error('Geçersiz kod alanı');
  if (
    index &&
    !failureCatalogV2.some(
      (item) => item.field === CODE_FIELDS[index - 1] && item.id === parentId,
    )
  )
    throw new Error('Geçersiz üst kod');
  return failureCatalogV2.filter(
    (item) => item.field === field && (!index || item.parentId === parentId),
  );
}

export function managedFaultCodeCheck(
  field: FaultCodeField,
  column: string,
): string {
  const prefix = {
    reasonCode: 'ARZ',
    causeCode: 'SBP',
    rootCauseCode: 'KNK',
    resolutionCode: 'CZM',
  }[field];
  const legacy = LEGACY_VALUES[field].map((value) => `'${value}'`).join(', ');
  return `(("fault_code_version" = 'legacy-v1' AND "${column}" IN (${legacy})) OR ("fault_code_version" = 'edas-v2' AND "${column}" ~ '^${prefix}-[A-Z0-9]{2}$'))`;
}
