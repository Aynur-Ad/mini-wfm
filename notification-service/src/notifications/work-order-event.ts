// B10: olay sözleşmesi yayıncıdan bağımsız tanımlanır.
export interface WorkOrderEvent {
  commentId?: number;
  authorAccountId?: number;
  eventId: string;
  correlationId: string;
  workOrderId: number;
  workOrderCode: string;
  teamId: number | null;
  occurredAt: string;
  fromStatus: string;
  toStatus: string;
  workforceUserIds: number[];
  recipientAccountIds?: number[];
}
