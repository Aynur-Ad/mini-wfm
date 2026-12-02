import { describe, expect, it } from 'vitest';
import { getMetadataArgsStorage } from 'typeorm';
import { WorkOrder } from './entities/work-order.entity.js';

describe('Kod kataloğu CHECK migration farkı', () => {
  it('eski adları bırakarak dört genişletilmiş kısıtın migration tarafından bulunmasını sağlar', () => {
    const checks = getMetadataArgsStorage().checks.filter(
      (check) => check.target === WorkOrder,
    );
    const columns = [
      'reason_code',
      'cause_code',
      'root_cause_code',
      'resolution_code',
    ];
    const oldNames = columns.map((column) => `CHK_work_order_${column}_v2`);
    // TypeORM 1.1.x dropOldChecks/createNewChecks compares names, not expressions.
    expect(
      oldNames.filter((name) => !checks.some((check) => check.name === name)),
    ).toHaveLength(4);
    const additions = checks.filter((check) => !oldNames.includes(check.name!));
    expect(additions).toHaveLength(5);
    for (const [index, column] of columns.entries()) {
      const check = additions.find(
        (check) => check.name === `CHK_work_order_${column}_v3`,
      );
      expect(check).toBeDefined();
      expect(check!.expression).toContain("'legacy-v1'");
      expect(check!.expression).toContain("'edas-v2'");
      expect(check!.expression).toContain(
        [
          '^ARZ-[A-Z0-9]{2}$',
          '^SBP-[A-Z0-9]{2}$',
          '^KNK-[A-Z0-9]{2}$',
          '^CZM-[A-Z0-9]{2}$',
        ][index],
      );
    }
    expect(
      additions.some(
        (check) => check.name === 'CHK_work_order_fault_code_version',
      ),
    ).toBe(true);
  });
  it('mevcut kod sütunlarını altı karakterde tutar; üreticiye veri silen tür/uzunluk farkı vermez', () => {
    const columns = getMetadataArgsStorage().columns.filter(
      (column) =>
        column.target === WorkOrder &&
        ['reasonCode', 'causeCode', 'rootCauseCode', 'resolutionCode'].includes(
          column.propertyName,
        ),
    );
    expect(columns).toHaveLength(4);
    for (const column of columns) {
      expect(column.options.type).toBe('varchar');
      expect(column.options.length).toBe(6);
    }
  });
});
