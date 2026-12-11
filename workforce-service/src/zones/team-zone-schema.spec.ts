import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { DataSource } from 'typeorm';
import { SnakeNamingStrategy } from 'typeorm-naming-strategies';
import { TeamZone } from './entities/team-zone.entity.js';
import { Team } from '../teams/entities/team.entity.js';
import { WorkforceUser } from '../workforce_users/entities/workforce_user.entity.js';
describe('Ekip bölgesi ORM şeması', () => {
  it('tek ekip ilişkisi, geography Polygon ve GIST indeks migration ile uyumludur', async () => {
    const source = new DataSource({
      type: 'postgres',
      entities: [TeamZone, Team, WorkforceUser],
      namingStrategy: new SnakeNamingStrategy(),
    });
    await (
      source as unknown as { buildMetadatas(): Promise<void> }
    ).buildMetadatas();
    const table = source.getMetadata(TeamZone);
    expect(table.tablePath).toBe('workforce.team_zone');
    expect(table.foreignKeys).toHaveLength(1);
    expect(table.foreignKeys[0]).toMatchObject({
      name: 'FK_team_zone_team',
      onDelete: 'CASCADE',
    });
    expect(table.uniques).toHaveLength(1);
    expect(
      table.uniques[0].columns.map((column) => column.databaseName),
    ).toEqual(['team_id']);
    expect(table.findColumnWithPropertyName('area')).toMatchObject({
      type: 'geography',
      srid: 4326,
      spatialFeatureType: 'Polygon',
      isNullable: false,
    });
    expect(table.indices[0]).toMatchObject({
      name: 'IDX_team_zone_area',
      isSpatial: true,
    });
    expect(table.primaryColumns[0].generationStrategy).toBe('identity');
  });
});
