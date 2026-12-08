import type { FaultCodeField } from "../work-orders/fault-codes";
export interface CatalogNode {
  id: number;
  code: string;
  field: FaultCodeField;
  description: string;
  descriptionEn: string;
  active: boolean;
  mappingCode?: string | null;
  updatedAt?: string;
  updatedBy?: string | null;
}
export interface ChainContext {
  resolutionCode?: string;
  reasonCode?: string;
  causeCode?: string;
  rootCauseCode?: string;
}
export interface CatalogChain {
  id: number;
  reasonId: number;
  causeId: number | null;
  rootCauseId: number | null;
  resolutionId: number | null;
  isActive: boolean;
}
export type CatalogAction =
  | {
      kind: "add";
      field: FaultCodeField;
      context?: ChainContext;
      parentId?: string | null;
      code: string;
      description: string;
      descriptionEn?: string;
      mappingCode?: string | null;
      isActive?: boolean;
    }
  | {
      kind: "edit";
      field: FaultCodeField;
      id: number;
      code?: string;
      description?: string;
      descriptionEn?: string;
      mappingCode?: string | null;
      isActive?: boolean;
    }
  | { kind: "delete"; field: FaultCodeField; id: number }
  | { kind: "link"; field: FaultCodeField; id: number; context: ChainContext }
  | { kind: "unlink"; field: FaultCodeField; id: number; context: ChainContext }
  | { kind: "reset" };
