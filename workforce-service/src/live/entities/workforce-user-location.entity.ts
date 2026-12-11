import {
  Column,
  Entity,
  Index,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { WorkforceUser } from '../../workforce_users/entities/workforce_user.entity.js';
import { pointTransformer } from '../../common/geo/point.transformer.js';
import type { Point } from '../../common/geo/point.transformer.js';
@Entity({ schema: 'workforce', name: 'workforce_user_location' })
export class WorkforceUserLocation {
  @PrimaryColumn({ type: 'int' }) workforceUserId: number;
  @OneToOne(() => WorkforceUser, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'workforce_user_id',
    foreignKeyConstraintName: 'FK_workforce_user_location_user',
  })
  user: Relation<WorkforceUser>;
  @Index('IDX_workforce_user_location_location', { spatial: true })
  @Column({
    type: 'geography',
    spatialFeatureType: 'Point',
    srid: 4326,
    transformer: pointTransformer,
  })
  location: Point;
  @Index('IDX_workforce_user_location_recorded_at')
  @Column({ type: 'timestamptz' })
  recordedAt: Date;
  @UpdateDateColumn({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  updatedAt: Date;
}
