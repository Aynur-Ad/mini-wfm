import type {
  WorkOrderPriority,
  WorkOrderStatus,
} from '../work-order.enums.js';
export interface QueryWorkOrderMapDto {
  bbox: string;
  status?: WorkOrderStatus[];
  priority?: WorkOrderPriority;
  teamId?: number;
  overdue?: boolean;
}
export interface QueryNearbyWorkOrdersDto {
  lat: number;
  lng: number;
  radius?: number;
}
