import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
@Entity({ schema: 'workforce', name: 'leave_request' })
export class LeaveRequest {
  @PrimaryGeneratedColumn() id: number;
  @Column({ type: 'int' }) workforceUserId: number;
  @Column({
    type: 'enum',
    enum: ['ANNUAL', 'SICK', 'UNPAID', 'OTHER'],
    enumName: 'leave_type',
  })
  type: string;
  @Column({ type: 'date' }) startDate: string;
  @Column({ type: 'date' }) endDate: string;
  @Column({ type: 'numeric', precision: 4, scale: 1 }) workdays: string;
  @Column({ type: 'varchar', length: 500, nullable: true }) reason:
    string | null;
  @Column({
    type: 'enum',
    enum: ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED'],
    enumName: 'leave_status',
    default: 'PENDING',
  })
  status: string;
  @Column({ type: 'int' }) createdById: number;
  @Column({ type: 'int', nullable: true }) decidedById: number | null;
  @Column({ type: 'timestamptz', nullable: true }) decidedAt: Date | null;
  @Column({ type: 'varchar', length: 500, nullable: true }) decisionNote:
    string | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ type: 'timestamptz' }) updatedAt: Date;
}
