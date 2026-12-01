import { http } from "../api/http";
import { failureCatalogV2 } from "../data/failure-catalog-v2";
import type { FaultCodeField } from "../work-orders/fault-codes";

export interface FailureCode {
  id: string;
  code: string;
  field: FaultCodeField;
  parentId: string | null;
  description: string;
  descriptionEn: string;
}
export interface FailureCodeTransport {
  list(
    field: FaultCodeField,
    parentId?: string,
    signal?: AbortSignal,
  ): Promise<FailureCode[]>;
}
const paths: Record<FaultCodeField, string> = {
  reasonCode: "reasons",
  causeCode: "causes",
  rootCauseCode: "root-causes",
  resolutionCode: "resolutions",
};
export function createMockFailureCodeTransport(
  delay = 180,
): FailureCodeTransport {
  return {
    async list(field, parentId, signal) {
      await new Promise<void>((resolve, reject) => {
        if (signal?.aborted) {
          reject(new DOMException("Aborted", "AbortError"));
          return;
        }
        const abort = () => {
          clearTimeout(timer);
          reject(new DOMException("Aborted", "AbortError"));
        };
        const timer = setTimeout(() => {
          signal?.removeEventListener("abort", abort);
          resolve();
        }, delay);
        signal?.addEventListener("abort", abort, { once: true });
      });
      return failureCatalogV2
        .filter(
          (item) =>
            item.field === field &&
            (field === "reasonCode" || item.parentId === parentId),
        )
        .map((item) => ({ ...item }));
    },
  };
}
export const httpFailureCodeTransport: FailureCodeTransport = {
  async list(field, parentId, signal) {
    return (
      await http.get<FailureCode[]>(`/failure-codes/${paths[field]}`, {
        params: parentId ? { parentId } : undefined,
        signal,
      })
    ).data;
  },
};
// Facade contract stays the same when switching from local simulation to HTTP.
export function createFailureCodeService(transport: FailureCodeTransport) {
  return {
    getReasonCodes: (signal?: AbortSignal) =>
      transport.list("reasonCode", undefined, signal),
    getCauseCodes: (reasonId: string, signal?: AbortSignal) =>
      transport.list("causeCode", reasonId, signal),
    getRootCauseCodes: (causeId: string, signal?: AbortSignal) =>
      transport.list("rootCauseCode", causeId, signal),
    getResolutionCodes: (rootCauseId: string, signal?: AbortSignal) =>
      transport.list("resolutionCode", rootCauseId, signal),
  };
}
export const {
  getReasonCodes,
  getCauseCodes,
  getRootCauseCodes,
  getResolutionCodes,
} = createFailureCodeService(
  import.meta.env.VITE_FAILURE_CODE_SOURCE === "http"
    ? httpFailureCodeTransport
    : createMockFailureCodeTransport(),
);
