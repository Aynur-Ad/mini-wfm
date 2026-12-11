import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Team } from '../../teams/entities/team.entity.js';
import type { GeoPolygon } from '../../common/geo/polygon.js';

@Entity({ schema: 'workforce', name: 'team_zone' })
@Unique('UQ_team_zone_team', ['teamId'])
@Check(
  'CHK_team_zone_valid',
  'ST_IsValid("area"::geometry,0) AND NOT ST_IsEmpty("area"::geometry)',
)
export class TeamZone {
  @PrimaryGeneratedColumn('identity', {
    primaryKeyConstraintName: 'PK_team_zone',
  })
  id: number;
  @Column({ type: 'int' }) teamId: number;
  @ManyToOne(() => Team, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'team_id',
    foreignKeyConstraintName: 'FK_team_zone_team',
  })
  team: Relation<Team>;
  @Index('IDX_team_zone_area', { spatial: true })
  @Column({ type: 'geography', spatialFeatureType: 'Polygon', srid: 4326 })
  area: GeoPolygon;
  @CreateDateColumn({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  createdAt: Date;
  @UpdateDateColumn({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt: Date;
}
