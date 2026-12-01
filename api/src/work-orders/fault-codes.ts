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
