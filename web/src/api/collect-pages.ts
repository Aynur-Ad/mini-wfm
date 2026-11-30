import type { PaginatedResponse } from "../types";

// Publish a result only after every page has loaded successfully.
export async function collectPages<T extends { id: number }>(
  getPage: (page: number) => Promise<PaginatedResponse<T>>,
  limit = 100,
): Promise<T[]> {
  const records = new Map<number, T>();
  for (let page = 1; ; page++) {
    const result = await getPage(page);
    for (const row of result.data) records.set(row.id, row);
    if (!result.data.length || page * limit >= result.total)
      return [...records.values()];
  }
}
