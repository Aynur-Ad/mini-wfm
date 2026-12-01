import type { WorkOrderPriority } from '../work-order.enums.js';
export class UpdateWorkOrderDto {
  id: number;
  version: number;
  title?: string;
  description?: string | null;
  priority?: WorkOrderPriority;
  dueAt?: string;
  reasonCode?: string | null;
  causeCode?: string | null;
  rootCauseCode?: string | null;
  resolutionCode?: string | null;
}
