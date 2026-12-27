export interface PageMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export function buildMeta(total: number, page: number, limit: number): PageMeta {
  return { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
}
