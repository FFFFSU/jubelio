export interface PageQuery {
  page: number;
  limit: number;
}

export function pageMeta(page: number, limit: number, total: number) {
  return { page, limit, total, hasMore: page * limit < total };
}

export function pageOffset({ page, limit }: PageQuery): number {
  return (page - 1) * limit;
}

export function pageQuerySchema(defaultLimit: number, extra: Record<string, object> = {}) {
  return {
    type: 'object',
    properties: {
      page: { type: 'integer', minimum: 1, default: 1 },
      limit: { type: 'integer', minimum: 1, maximum: 50, default: defaultLimit },
      ...extra,
    },
  };
}
