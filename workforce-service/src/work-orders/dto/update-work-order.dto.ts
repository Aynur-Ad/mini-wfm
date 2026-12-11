import type { WorkOrderPriority } from '../work-order.enums.js';
export class UpdateWorkOrderDto {
  id: number;
  version: number;
  title?: string;
  description?: string | null;
  priority?: WorkOrderPriority;
  dueAt?: string;
  faultCodeVersion?: 'legacy-v1' | 'edas-v2';
  reasonCode?: string | null;
  causeCode?: string | null;
  rootCauseCode?: string | null;
  resolutionCode?: string | null;
}
