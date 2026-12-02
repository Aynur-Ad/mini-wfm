import { Check, Column, Entity, PrimaryColumn } from 'typeorm';
import type { CatalogNode } from '../catalog-model.js';
@Entity({ schema: 'workforce', name: 'failure_code_catalog' })
@Check('CHK_failure_code_catalog_singleton', '"id" = 1')
@Check('CHK_failure_code_catalog_revision', '"revision" > 0')
@Check('CHK_failure_code_catalog_nodes', `jsonb_typeof("nodes") = 'array'`)
export class FailureCodeCatalog {
  @PrimaryColumn({
    type: 'int',
    primaryKeyConstraintName: 'PK_failure_code_catalog',
  })
  id: number;
  @Column({ type: 'int', default: 1 }) revision: number;
  @Column({ type: 'jsonb' }) nodes: CatalogNode[];
}
