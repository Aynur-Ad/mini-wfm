export type LeaveStatus =
  'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED';
export type LeaveAction = 'approve' | 'reject' | 'cancel' | 'expire';
export const LEAVE_TRANSITIONS: Readonly<
  Record<
    LeaveStatus,
    Partial<
      Record<LeaveAction, { next: LeaveStatus; roles: readonly string[] }>
    >
  >
> = {
  PENDING: {
    approve: { next: 'APPROVED', roles: ['ADMIN'] },
    reject: { next: 'REJECTED', roles: ['ADMIN'] },
    cancel: { next: 'CANCELLED', roles: ['ADMIN', 'PLANNER'] },
    expire: { next: 'EXPIRED', roles: ['SYSTEM'] },
  },
  APPROVED: { cancel: { next: 'CANCELLED', roles: ['ADMIN'] } },
  REJECTED: {},
  CANCELLED: {},
  EXPIRED: {},
};
export function leaveTransition(
  status: LeaveStatus,
  action: LeaveAction,
  role: string,
  start: string,
  today: string,
) {
  const rule = LEAVE_TRANSITIONS[status]?.[action];
  if (!rule)
    return { statusCode: 409, message: 'Bu durum geçişine izin verilmiyor' };
  if (!rule.roles.includes(role))
    return { statusCode: 403, message: 'Bu işlem için yetkiniz yok' };
  if (status === 'APPROVED' && action === 'cancel' && start <= today)
    return {
      statusCode: 409,
      message: 'Başlangıç günü gelen izin iptal edilemez',
    };
  return rule.next;
}
