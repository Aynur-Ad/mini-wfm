import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { WorkOrder } from './work-order.entity.js';
import { Account } from '../../accounts/entities/account.entity.js';
@Entity({ schema: 'workforce', name: 'work_order_attachment' })
@Index('IDX_work_order_attachment_order', ['workOrderId'])
export class WorkOrderAttachment {
  @PrimaryGeneratedColumn() id: number;
  @Column({ type: 'int' }) workOrderId: number;
  @ManyToOne(() => WorkOrder, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'work_order_id' })
  workOrder: Relation<WorkOrder>;
  @Column({ type: 'int' }) uploadedById: number;
  @ManyToOne(() => Account, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'uploaded_by_id' })
  uploadedBy: Relation<Account>;
  @Column({ type: 'varchar', length: 255 }) originalName: string;
  @Column({ type: 'uuid', unique: true }) storedName: string;
  @Column({ type: 'varchar', length: 50 }) mimeType: string;
  @Column({ type: 'int' }) sizeBytes: number;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}
