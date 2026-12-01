import { describe, it, expect } from 'vitest';
import { DataSource, Table } from 'typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';
import { Account } from '../accounts/entities/account.entity.js';
import { AuthSession } from '../accounts/entities/auth-session.entity.js';
import { Team } from '../teams/entities/team.entity.js';
import { WorkforceUser } from '../workforce_users/entities/workforce_user.entity.js';
import { Shift } from '../shifts/entities/shift.entity.js';
import { WorkOrder } from '../work-orders/entities/work-order.entity.js';
import { WorkOrderStatusHistory } from '../work-orders/entities/work-order-status-history.entity.js';
class MetadataSource extends DataSource {
  buildForTest() {
    return this.buildMetadatas();
  }
}
describe('PostgreSQL varsayılan enum şema farkları', () => {
  it('aynı enumları tekrar oluşturacak yapay metadata farkı üretmez', async () => {
    const source = new MetadataSource({
      type: 'postgres',
      database: 'metadata_only',
      namingStrategy: new SnakeNamingStrategy(),
      entities: [
        Account,
        AuthSession,
        Team,
        WorkforceUser,
        Shift,
        WorkOrder,
        WorkOrderStatusHistory,
      ],
    });
    await source.buildForTest();
    let count = 0;
    for (const entity of [Account, WorkOrder]) {
      const metadata = source.getMetadata(entity),
        table = Table.create(metadata, source.driver);
      const enums = table.columns.filter((column) => column.type === 'enum');
      // PostgreSQL introspection omits enumName for the default table_column_enum name.
      for (const column of enums) {
        column.enumName = undefined;
        count++;
      }
      expect(
        source.driver.findChangedColumns(
          enums,
          metadata.columns.filter((column) => column.type === 'enum'),
        ),
      ).toEqual([]);
    }
    expect(count).toBe(3);
  });
});
