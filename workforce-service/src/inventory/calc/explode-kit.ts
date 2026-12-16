export interface Component {
  componentId: number;
  quantity: number;
}
export type ComponentsByKit = ReadonlyMap<number, readonly Component[]>;
export function explodeKit(
  materialId: number,
  quantity: number,
  componentsByKit: ComponentsByKit,
): { materialId: number; quantity: number }[] {
  if (!Number.isFinite(quantity) || quantity <= 0)
    throw new Error('Geçersiz miktar');
  const totals = new Map<number, number>();
  const walk = (id: number, qty: number, path: ReadonlySet<number>) => {
    if (path.has(id)) throw new Error('Malzeme ağacında döngü oluşur');
    const children = componentsByKit.get(id);
    if (children === undefined) {
      totals.set(id, (totals.get(id) ?? 0) + qty);
      return;
    }
    if (!children.length) throw new Error('Kit içeriği boş');
    const next = new Set(path).add(id);
    for (const c of children) walk(c.componentId, qty * c.quantity, next);
  };
  walk(materialId, quantity, new Set());
  return [...totals]
    .sort(([a], [b]) => a - b)
    .map(([materialId, quantity]) => ({
      materialId,
      quantity: Math.round((quantity + Number.EPSILON) * 100) / 100,
    }));
}
