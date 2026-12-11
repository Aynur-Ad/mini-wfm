import { failureCatalogV2 } from './data/failure-catalog-v2.js';
export type FaultCodeField =
  'reasonCode' | 'causeCode' | 'rootCauseCode' | 'resolutionCode';
interface FailureCode {
  id: string;
  code: string;
  field: FaultCodeField;
  parentId: string | null;
  description: string;
  descriptionEn: string;
}
export interface CatalogNode extends FailureCode {
  mappingCode?: string | null;
  updatedAt?: string;
  updatedBy?: string | null;
  active: boolean;
}
export interface CatalogSnapshot {
  schemaVersion: 1;
  revision: number;
  nodes: CatalogNode[];
}
export type CatalogAction =
  | {
      kind: 'add';
      field: FaultCodeField;
      parentId: string | null;
      code: string;
      description: string;
      descriptionEn?: string;
      mappingCode?: string | null;
      isActive?: boolean;
    }
  | {
      kind: 'edit';
      id: string;
      code?: string;
      description?: string;
      descriptionEn?: string;
      mappingCode?: string | null;
      isActive?: boolean;
    }
  | { kind: 'delete'; id: string }
  | { kind: 'reset' };
export const catalogStorageKey = 'ekipera.failure-catalog.v1';
const fields = [
  'reasonCode',
  'causeCode',
  'rootCauseCode',
  'resolutionCode',
] as const;
const prefixes = ['ARZ', 'SBP', 'KNK', 'CZM'];
export const defaultCatalog = (): CatalogSnapshot => ({
  schemaVersion: 1,
  revision: 1,
  nodes: failureCatalogV2.map((node) => ({ ...node, active: true })),
});
export function validCatalog(value: unknown): value is CatalogSnapshot {
  if (!value || typeof value !== 'object') return false;
  const catalog = value as CatalogSnapshot;
  if (
    catalog.schemaVersion !== 1 ||
    !Number.isSafeInteger(catalog.revision) ||
    catalog.revision < 1 ||
    !Array.isArray(catalog.nodes) ||
    catalog.nodes.length > 5000
  )
    return false;
  const map = new Map<string, CatalogNode>();
  for (const node of catalog.nodes) {
    if (!node || typeof node !== 'object') return false;
    const index = fields.indexOf(node.field);
    if (
      index < 0 ||
      typeof node.code !== 'string' ||
      node.id !== node.code ||
      !new RegExp(`^${prefixes[index]}-[A-Z0-9]{2}$`).test(node.code) ||
      typeof node.active !== 'boolean' ||
      typeof node.description !== 'string' ||
      !node.description.trim() ||
      node.description.length > 240 ||
      typeof node.descriptionEn !== 'string' ||
      node.descriptionEn.length > 240 ||
      map.has(node.id)
    )
      return false;
    map.set(node.id, node);
  }
  return catalog.nodes.every((node) => {
    const index = fields.indexOf(node.field);
    if (!index) return node.parentId === null;
    const parent = map.get(node.parentId ?? '');
    return (
      parent?.field === fields[index - 1] && (!node.active || parent.active)
    );
  });
}
export function descendants(
  nodes: readonly CatalogNode[],
  id: string,
): string[] {
  const result = [id];
  for (let i = 0; i < result.length; i++)
    result.push(
      ...nodes
        .filter((node) => node.parentId === result[i])
        .map((node) => node.id),
    );
  return result;
}
export function applyCatalogAction(
  current: CatalogSnapshot,
  action: CatalogAction,
): CatalogSnapshot {
  let nodes = current.nodes.map((node) => ({ ...node }));
  if (action.kind === 'reset') {
    const defaults = defaultCatalog().nodes,
      ids = new Set(defaults.map((node) => node.id));
    nodes = [
      ...defaults,
      ...nodes
        .filter((node) => !ids.has(node.id))
        .map((node) => ({ ...node, active: false })),
    ];
  } else if (action.kind === 'delete') {
    const ids = new Set(descendants(nodes, action.id));
    if (!nodes.some((node) => node.id === action.id && node.active))
      throw new Error('Kod bulunamadı');
    nodes = nodes.map((node) =>
      ids.has(node.id) ? { ...node, active: false } : node,
    );
  } else {
    const prior =
      action.kind === 'edit'
        ? nodes.find((node) => node.id === action.id)
        : undefined;
    const code = (action.code ?? prior?.code ?? '').trim().toUpperCase(),
      description = (action.description ?? prior?.description ?? '').trim(),
      descriptionEn = action.descriptionEn?.trim() || description;
    if (action.kind === 'add') {
      if (nodes.some((node) => node.id === code))
        throw new Error('Bu kod numarası daha önce kullanılmış');
      nodes.push({
        id: code,
        code,
        field: action.field,
        parentId: action.parentId,
        description,
        descriptionEn,
        active: true,
      });
    } else {
      const currentNode = nodes.find(
        (node) => node.id === action.id && node.active,
      );
      if (!currentNode) throw new Error('Kod bulunamadı');
      if (code !== action.id && nodes.some((node) => node.id === code))
        throw new Error('Bu kod numarası daha önce kullanılmış');
      nodes = nodes.map((node) =>
        node.id === action.id
          ? { ...node, id: code, code, description, descriptionEn }
          : node.parentId === action.id
            ? { ...node, parentId: code }
            : node,
      );
    }
  }
  const next: CatalogSnapshot = {
    schemaVersion: 1,
    revision: current.revision + 1,
    nodes,
  };
  if (!validCatalog(next))
    throw new Error('Kod biçimi veya hiyerarşi geçersiz');
  return next;
}
