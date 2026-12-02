import { Check, Column, Entity, PrimaryColumn } from 'typeorm';
@Entity({ schema: 'workforce', name: 'catalog_filter' })
@Check('CHK_catalog_filter_singleton', '"id" = 1')
@Check('CHK_catalog_filter_revision', '"revision" > 0')
export class CatalogFilter {
  @PrimaryColumn({
    type: 'int',
    primaryKeyConstraintName: 'PK_catalog_filter',
  })
  id: number;
  @Column({ type: 'int', default: 1 }) revision: number;
}
