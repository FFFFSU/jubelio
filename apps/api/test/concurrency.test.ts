import { beforeEach, describe, expect, it } from 'vitest';
import { sampleProduct, useTestApp } from './helpers';

// Each in-flight request runs its db.tx on its own pooled connection, so Promise.all is a real race.
const { app, db } = useTestApp();

// Open two pooled connections up front; otherwise the second request waits on a new connection
// while the first one finishes, and the "race" silently runs one after the other.
beforeEach(() => Promise.all([db.one('SELECT 1'), db.one('SELECT 1')]));

async function setupStock(...qtys: number[]) {
  await app.inject({ method: 'POST', url: '/api/products', payload: sampleProduct });
  const ids: number[] = [];
  for (const qty of qtys) {
    const res = await app.inject({
      method: 'POST',
      url: '/api/adjustments',
      payload: { sku: 'LAMP-1', qty },
    });
    expect(res.statusCode).toBe(201);
    ids.push(res.json().data.id);
  }
  return ids;
}

async function stock(): Promise<number> {
  return (await app.inject({ method: 'GET', url: '/api/products/LAMP-1' })).json().data.stock;
}

function sortedStatuses(results: { statusCode: number }[]) {
  return results.map((r) => r.statusCode).sort();
}

describe('concurrent adjustments on one product', () => {
  it('create: stock 5, two concurrent -5 → one 201, one 422, stock 0', async () => {
    await setupStock(5);
    const results = await Promise.all(
      [1, 2].map(() =>
        app.inject({
          method: 'POST',
          url: '/api/adjustments',
          payload: { sku: 'LAMP-1', qty: -5 },
        }),
      ),
    );
    expect(sortedStatuses(results)).toEqual([201, 422]);
    expect(results.find((r) => r.statusCode === 422)!.json().error.code).toBe('INSUFFICIENT_STOCK');
    expect(await stock()).toBe(0);
  });

  it('update: two concurrent edits that each fit alone but not together → one 200, one 422', async () => {
    const [, b, c] = await setupStock(7, -1, -1); // stock 5
    // Each alone: 5 + 1 - 5 = 1. Together: 7 - 5 - 5 = -3.
    const results = await Promise.all(
      [b, c].map((id) =>
        app.inject({ method: 'PUT', url: `/api/adjustments/${id}`, payload: { qty: -5 } }),
      ),
    );
    expect(sortedStatuses(results)).toEqual([200, 422]);
    expect(await stock()).toBe(1);
  });

  it('delete: two concurrent deletes of stock in that only fit one at a time → one 204, one 422', async () => {
    const [a, b] = await setupStock(5, 5, -5); // stock 5
    const results = await Promise.all(
      [a, b].map((id) => app.inject({ method: 'DELETE', url: `/api/adjustments/${id}` })),
    );
    expect(sortedStatuses(results)).toEqual([204, 422]);
    expect(await stock()).toBe(0);
  });
});
