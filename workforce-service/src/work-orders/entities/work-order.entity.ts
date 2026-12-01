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
  VersionColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Team } from '../../teams/entities/team.entity.js';
import { Account } from '../../accounts/entities/account.entity.js';
import { WorkOrderPriority, WorkOrderStatus } from '../work-order.enums.js';

@Entity({ schema: 'workforce', name: 'work_order' })
@Unique('UQ_work_order_code', ['code'])
@Check(
  'CHK_work_order_reason_code',
  "\"reason_code\" IN ('ARZ-01', 'ARZ-02', 'ARZ-03', 'ARZ-04')",
)
@Check(
  'CHK_work_order_cause_code',
  "\"cause_code\" IN ('SBP-01', 'SBP-02', 'SBP-03', 'SBP-04')",
)
@Check(
  'CHK_work_order_root_cause_code',
  "\"root_cause_code\" IN ('KNK-01', 'KNK-02', 'KNK-03', 'KNK-04')",
)
@Check(
  'CHK_work_order_resolution_code',
  "\"resolution_code\" IN ('CZM-01', 'CZM-02', 'CZM-03', 'CZM-05')",
)
export class WorkOrder {
  @PrimaryGeneratedColumn({ primaryKeyConstraintName: 'PK_work_order' })
  id: number;
  @Column({ type: 'varchar', length: 20 }) code: string;
  @Column({ type: 'varchar', length: 200 }) title: string;
  @Column({ type: 'text', nullable: true }) description: string | null;
  // Default enum names match the existing PostgreSQL types; do not repeat enumName.
  @Column({
    type: 'enum',
    enum: WorkOrderPriority,
    default: WorkOrderPriority.MEDIUM,
  })
  priority: WorkOrderPriority;
  @Column({
    type: 'enum',
    enum: WorkOrderStatus,
    default: WorkOrderStatus.OPEN,
  })
  status: WorkOrderStatus;
  @Index('IDX_work_order_team_id')
  @Column({ type: 'int', nullable: true })
  teamId: number | null;
  @ManyToOne(() => Team, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'team_id',
    foreignKeyConstraintName: 'FK_work_order_team',
  })
  team: Relation<Team> | null;
  @Column({ type: 'varchar', length: 6, nullable: true }) reasonCode:
    string | null;
  @Column({ type: 'varchar', length: 6, nullable: true }) causeCode:
    string | null;
  @Column({ type: 'varchar', length: 6, nullable: true }) rootCauseCode:
    string | null;
  @Column({ type: 'varchar', length: 6, nullable: true }) resolutionCode:
    string | null;
  @Column({ type: 'timestamptz' }) dueAt: Date;
  @Column({ type: 'timestamptz', nullable: true })
  overdueNotifiedAt: Date | null;
  @VersionColumn({ type: 'int', default: 1 }) version: number;
  @Column({ type: 'int' }) createdById: number;
  @ManyToOne(() => Account, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'created_by_id',
    foreignKeyConstraintName: 'FK_work_order_created_by',
  })
  createdBy: Relation<Account>;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ type: 'timestamptz' }) updatedAt: Date;
}
