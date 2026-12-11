import { Check, Column, Entity, PrimaryColumn } from 'typeorm';
@Entity({ schema: 'workforce', name: 'catalog_metadata' })
@Check('CHK_catalog_metadata_singleton', '"id" = 1')
@Check('CHK_catalog_metadata_revision', '"revision" > 0')
export class CatalogMetadata {
  @PrimaryColumn({
    type: 'int',
    primaryKeyConstraintName: 'PK_catalog_metadata',
  })
  id: number;
  @Column({ type: 'int', default: 1 }) revision: number;
}
