import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Account } from './account.entity.js';
@Entity({ schema: 'workforce', name: 'auth_session' })
export class AuthSession {
  @PrimaryColumn({
    type: 'varchar',
    length: 32,
    primaryKeyConstraintName: 'PK_auth_session',
  })
  sessionId: string;
  @Column({ type: 'varchar', length: 64, select: false }) tokenHash: string;
  @Index('IDX_auth_session_account_id')
  @Column({ type: 'int' })
  accountId: number;
  @ManyToOne(() => Account, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'account_id',
    foreignKeyConstraintName: 'FK_auth_session_account',
  })
  account: Relation<Account>;
  @Index('IDX_auth_session_expires_at')
  @Column({ type: 'timestamptz' })
  expiresAt: Date;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}
