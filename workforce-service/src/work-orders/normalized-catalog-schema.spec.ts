import { CatalogMetadata } from './entities/catalog-metadata.entity.js';
import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';
import { describe, expect, it } from 'vitest';
import {
  WorkOrderReason,
  WorkOrderCause,
  WorkOrderRootCause,
  WorkOrderResolution,
} from './entities/work-order-codes.entity.js';
import { CatalogFilter } from './entities/catalog-filter.entity.js';
describe('Normalize katalog ORM şeması', () => {
  it('dört koleksiyonun FK ve indeksleri JSON bağımlılığı olmadan kurulabilir', async () => {
    const source = new DataSource({
      type: 'postgres',
      namingStrategy: new SnakeNamingStrategy(),
      entities: [
        WorkOrderReason,
        WorkOrderCause,
        WorkOrderRootCause,
        WorkOrderResolution,
        CatalogFilter,
        CatalogMetadata,
      ],
    });
    // Build metadata without connecting to a real database.
    await (
      source as unknown as { buildMetadatas(): Promise<void> }
    ).buildMetadatas();
    const tables = source.entityMetadatas;
    const codeNames = [
      'reason_code',
      'cause_code',
      'root_cause_code',
      'solution_code',
    ];
    expect(tables.filter((t) => codeNames.includes(t.tableName))).toHaveLength(
      4,
    );
    const meta = source.getMetadata(CatalogMetadata);
    expect(meta.columns.map((c) => c.databaseName).sort()).toEqual([
      'id',
      'revision',
    ]);
    for (const table of tables.filter((t) => codeNames.includes(t.tableName))) {
      expect(table.findColumnWithPropertyName('mappingCode')?.isNullable).toBe(
        true,
      );
      expect(table.findColumnWithPropertyName('mappingCode')?.length).toBe(
        '100',
      );
      expect(table.findColumnWithPropertyName('updatedAt')?.isUpdateDate).toBe(
        true,
      );
      expect(table.findColumnWithPropertyName('updatedBy')?.isNullable).toBe(
        true,
      );
      const unique = table.indices.find((index) =>
        index.name.endsWith('_active_mapping_code'),
      );
      expect(unique?.isUnique).toBe(true);
      expect(unique?.where).toBe(
        '"is_active" = true AND "mapping_code" IS NOT NULL',
      );
    }
    for (const entity of [
      WorkOrderReason,
      WorkOrderCause,
      WorkOrderRootCause,
      WorkOrderResolution,
    ]) {
      const table = source.getMetadata(entity);
      expect(table.foreignKeys).toHaveLength(0);
      expect(table.primaryColumns[0].type).toBe('int');
      expect(table.primaryColumns[0].isGenerated).toBe(true);
    }
    const chain = source.getMetadata(CatalogFilter);
    expect(
      chain.foreignKeys
        .map((key) => key.referencedEntityMetadata.tableName)
        .sort(),
    ).toEqual([...codeNames].sort());
    expect(chain.foreignKeys).toHaveLength(4);
    expect(chain.findColumnWithPropertyName('revision')).toBeUndefined();
    expect(chain.primaryColumns[0].isGenerated).toBe(true);
  });
});
