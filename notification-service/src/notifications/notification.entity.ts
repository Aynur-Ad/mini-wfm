import {
  Column,
  Check,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
@Entity({ schema: 'notification', name: 'notification' })
@Check(
  'CHK_notification_recipient',
  '(workforce_user_id IS NOT NULL)::int+(account_id IS NOT NULL)::int=1',
)
@Unique('UQ_notification_event_recipient', ['eventId', 'workforceUserId'])
@Unique('UQ_notification_event_account', ['eventId', 'accountId'])
@Index('IDX_notification_account_read', ['accountId', 'readAt'])
@Index('IDX_notification_user_created', ['workforceUserId', 'createdAt'])
export class Notification {
  @PrimaryGeneratedColumn() id: number;
  @Column({ type: 'uuid' }) eventId: string;
  @Column({ type: 'varchar', length: 60 }) type: string;
  @Column({ type: 'int', nullable: true }) workforceUserId: number | null;
  @Column({ type: 'int', nullable: true }) accountId: number | null;
  @Column({ type: 'timestamptz', nullable: true }) readAt: Date | null;
  @Column({ type: 'varchar', length: 40, nullable: true }) entityType:
    string | null;
  @Column({ type: 'int', nullable: true }) entityId: number | null;
  @Column({ type: 'varchar', length: 200 }) title: string;
  @Column({ type: 'text' }) body: string;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}
