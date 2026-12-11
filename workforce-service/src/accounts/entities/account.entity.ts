import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  Unique,
} from 'typeorm';
import { AccountRole } from '../account-role.js';

@Entity({ schema: 'workforce', name: 'account' })
@Unique('UQ_account_username', ['username'])
@Check(
  'CHK_account_username_normalized',
  '"username" = lower(btrim("username")) AND length("username") > 0',
)
export class Account {
  @PrimaryGeneratedColumn({ primaryKeyConstraintName: 'PK_account' })
  id: number;

  @Column({ type: 'varchar', length: 50 })
  username: string;

  @Column({ type: 'varchar', length: 100, select: false })
  passwordHash: string;

  @Column({ type: 'enum', enum: AccountRole, enumName: 'account_role_enum' })
  role: AccountRole;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  // Preserve existing recovery/session columns in schema comparisons.
  // These private fields are excluded from normal account reads.
  @Column({ type: 'varchar', length: 254, nullable: true, select: false })
  recoveryEmail: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true, select: false })
  passwordResetHash: string | null;

  @Column({ type: 'timestamptz', nullable: true, select: false })
  passwordResetExpiresAt: Date | null;

  @Column({ type: 'int', default: 0, select: false })
  sessionVersion: number;

  @Column({ type: 'varchar', length: 16, nullable: true, select: false })
  recoveryPhone: string | null;

  @Column({ type: 'timestamptz', nullable: true, select: false })
  phoneVerifiedAt: Date | null;

  @Column({ type: 'varchar', length: 64, nullable: true, select: false })
  phoneCodeHash: string | null;

  @Column({ type: 'timestamptz', nullable: true, select: false })
  phoneCodeExpiresAt: Date | null;

  @Column({ type: 'int', default: 0, select: false })
  phoneCodeAttempts: number;

  @Column({ type: 'varchar', length: 5, nullable: true, select: false })
  passwordResetChannel: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}