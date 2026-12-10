import { describe, expect, it } from 'vitest';
import { sampleProduct, useTestApp } from './helpers';

const { db, inject } = useTestApp();

async function createProduct(overrides: Record<string, unknown> = {}) {
  const res = await inject({
    method: 'POST',
    url: '/api/products',
    payload: { ...sampleProduct, ...overrides },
  });
  expect(res.statusCode).toBe(201);
}

async function adjust(qty: number, sku = 'LAMP-1') {
  const res = await inject({ method: 'POST', url: '/api/adjustments', payload: { sku, qty } });
  expect(res.statusCode).toBe(201);
  return res.json().data as { id: number; qty: number; amount: number };
}

async function stockOf(sku = 'LAMP-1'): Promise<number> {
  return (await inject({ method: 'GET', url: `/api/products/${sku}` })).json().data.stock;
}

function expectError(
  res: { statusCode: number; json: () => unknown },
  status: number,
  code: string,
) {
  expect(res.statusCode).toBe(status);
  expect(res.json()).toEqual({
    error: expect.objectContaining({ code, message: expect.any(String) }),
  });
}

const post = (payload: object) => inject({ method: 'POST', url: '/api/adjustments', payload });
const put = (id: number, payload: object) =>
  inject({ method: 'PUT', url: `/api/adjustments/${id}`, payload });
const del = (id: number) => inject({ method: 'DELETE', url: `/api/adjustments/${id}` });

describe('POST /api/adjustments', () => {
  it('creates stock in with amount = price × qty', async () => {
    await createProduct();
    const res = await post({ sku: 'LAMP-1', qty: 3 });
    expect(res.statusCode).toBe(201);
    expect(res.json().data).toEqual({
      id: expect.any(Number),
      sku: 'LAMP-1',
      qty: 3,
      amount: 59.97,
      created_at: expect.any(String),
      updated_at: expect.any(String),
    });
    expect(await stockOf()).toBe(3);
  });

  it('creates stock out with a negative amount', async () => {
    await createProduct();
    await adjust(5);
    expect((await adjust(-2)).amount).toBe(-39.98);
    expect(await stockOf()).toBe(3);
  });

  it('allows taking stock exactly to 0', async () => {
    await createProduct();
    await adjust(5);
    await adjust(-5);
    expect(await stockOf()).toBe(0);
  });

  it('returns 422 when stock would go below 0, and writes nothing', async () => {
    await createProduct();
    await adjust(5);
    const res = await post({ sku: 'LAMP-1', qty: -6 });
    expectError(res, 422, 'INSUFFICIENT_STOCK');
    expect(res.json().error.details).toEqual({ sku: 'LAMP-1', stock: 5, change: -6 });
    expect(await db.one('SELECT count(*) AS n FROM adjustment_transactions')).toEqual({ n: 1 });
  });

  it('returns 422 for stock out on a product with no stock', async () => {
    await createProduct();
    expectError(await post({ sku: 'LAMP-1', qty: -1 }), 422, 'INSUFFICIENT_STOCK');
  });

  it('returns 404 for an unknown SKU', async () => {
    expectError(await post({ sku: 'NOPE', qty: 1 }), 404, 'NOT_FOUND');
  });

  it.each([
    ['qty = 0', { sku: 'LAMP-1', qty: 0 }, 'qty', 'MUST_NOT_BE_ZERO'],
    ['fractional qty', { sku: 'LAMP-1', qty: 1.5 }, 'qty', 'INVALID_TYPE'],
    ['qty above the cap', { sku: 'LAMP-1', qty: 1_000_001 }, 'qty', 'TOO_LARGE'],
    ['missing qty', { sku: 'LAMP-1' }, 'qty', 'REQUIRED'],
    ['missing sku', { qty: 1 }, 'sku', 'REQUIRED'],
    ['unknown field', { sku: 'LAMP-1', qty: 1, price: 5 }, 'price', 'NOT_ALLOWED'],
  ])('returns 400 for %s', async (_name, payload, field, code) => {
    await createProduct();
    const res = await post(payload);
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(res.json().error.details.fields[field].code).toBe(code);
  });

  it('returns 400 when the amount would not fit in the column', async () => {
    await createProduct({ price: 9999999999.99 });
    expectError(await post({ sku: 'LAMP-1', qty: 1000 }), 400, 'AMOUNT_OUT_OF_RANGE');
  });
});

describe('GET /api/adjustments', () => {
  it('lists table fields only, newest first, 10 per page by default', async () => {
    await createProduct();
    for (let i = 1; i <= 12; i++) await adjust(i);

    const first = (await inject({ method: 'GET', url: '/api/adjustments' })).json();
    expect(first.meta).toEqual({ page: 1, limit: 10, total: 12, hasMore: true });
    expect(first.data[0]).toEqual({
      id: 12,
      sku: 'LAMP-1',
      qty: 12,
      amount: 239.88,
      created_at: expect.any(String),
    });

    const second = (await inject({ method: 'GET', url: '/api/adjustments?page=2' })).json();
    expect(second.data.map((a: { id: number }) => a.id)).toEqual([2, 1]);
    expect(second.meta.hasMore).toBe(false);
  });

  it('sorts by sku or created_at; ties within a sku stay newest first', async () => {
    await createProduct({ sku: 'B-1' });
    await createProduct({ sku: 'A-1' });
    await adjust(1, 'B-1'); // id 1
    await adjust(2, 'A-1'); // id 2
    await adjust(3, 'B-1'); // id 3

    const ids = async (qs: string) =>
      (await inject({ method: 'GET', url: `/api/adjustments?${qs}` }))
        .json()
        .data.map((a: { id: number }) => a.id);

    expect(await ids('sort=created_at')).toEqual([1, 2, 3]);
    expect(await ids('sort=created_at&order=desc')).toEqual([3, 2, 1]);
    expect(await ids('sort=sku')).toEqual([2, 3, 1]);
    expectError(
      await inject({ method: 'GET', url: '/api/adjustments?sort=qty' }),
      400,
      'VALIDATION_ERROR',
    );
  });

  it('returns 400 for limit above 50', async () => {
    expectError(
      await inject({ method: 'GET', url: '/api/adjustments?limit=51' }),
      400,
      'VALIDATION_ERROR',
    );
  });
});

describe('GET /api/adjustments/:id', () => {
  it('returns the adjustment with updated_at', async () => {
    await createProduct();
    const { id } = await adjust(2);
    const res = await inject({ method: 'GET', url: `/api/adjustments/${id}` });
    expect(res.json().data).toMatchObject({ id, sku: 'LAMP-1', qty: 2, amount: 39.98 });
    expect(res.json().data.updated_at).toEqual(expect.any(String));
  });

  it('returns 404 for an unknown id and 400 for a non-numeric id', async () => {
    expectError(await inject({ method: 'GET', url: '/api/adjustments/999' }), 404, 'NOT_FOUND');
    expectError(
      await inject({ method: 'GET', url: '/api/adjustments/abc' }),
      400,
      'VALIDATION_ERROR',
    );
  });
});

describe('PUT /api/adjustments/:id', () => {
  it('updates qty and recomputes amount', async () => {
    await createProduct();
    const { id } = await adjust(3);
    const res = await put(id, { qty: 5 });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toMatchObject({ id, qty: 5, amount: 99.95 });
    expect(await stockOf()).toBe(5);
  });

  it('snapshots amount: a price change only applies when that adjustment is edited', async () => {
    await createProduct();
    const a = await adjust(2);
    const b = await adjust(1);
    await inject({
      method: 'PUT',
      url: '/api/products/LAMP-1',
      payload: { title: 'Lamp', image: sampleProduct.image, price: 10 },
    });

    await put(b.id, { qty: 3 });
    const amounts = await db.map(
      'SELECT id, amount FROM adjustment_transactions ORDER BY id',
      [],
      (r) => [r.id, r.amount],
    );
    expect(amounts).toEqual([
      [a.id, 39.98], // untouched: keeps the old price
      [b.id, 30], // edited: current price × new qty
    ]);
  });

  it('returns 422 when the new qty would take stock below 0', async () => {
    await createProduct();
    const stockIn = await adjust(10);
    await adjust(-8);
    // stock 2: changing +10 to +5 would leave -3
    expectError(await put(stockIn.id, { qty: 5 }), 422, 'INSUFFICIENT_STOCK');
    expect(await stockOf()).toBe(2);
  });

  it('returns 422 when making a stock out larger than the stock', async () => {
    await createProduct();
    await adjust(5);
    const out = await adjust(-2);
    expectError(await put(out.id, { qty: -6 }), 422, 'INSUFFICIENT_STOCK');
  });

  it('returns 400 for qty = 0, or a sku in the body', async () => {
    await createProduct();
    const { id } = await adjust(1);
    expectError(await put(id, { qty: 0 }), 400, 'VALIDATION_ERROR');
    const res = await put(id, { qty: 2, sku: 'OTHER' });
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(res.json().error.details.fields).toHaveProperty('sku');
  });

  it('returns 404 for an unknown id', async () => {
    expectError(await put(999, { qty: 1 }), 404, 'NOT_FOUND');
  });
});

describe('DELETE /api/adjustments/:id', () => {
  it('deletes the adjustment', async () => {
    await createProduct();
    const { id } = await adjust(3);
    const res = await del(id);
    expect(res.statusCode).toBe(204);
    expect(await stockOf()).toBe(0);
  });

  it('deleting a stock out raises stock', async () => {
    await createProduct();
    await adjust(5);
    const out = await adjust(-5);
    expect((await del(out.id)).statusCode).toBe(204);
    expect(await stockOf()).toBe(5);
  });

  it('returns 422 when deleting a +10 while stock is 5', async () => {
    await createProduct();
    const stockIn = await adjust(10);
    await adjust(-5);
    expectError(await del(stockIn.id), 422, 'INSUFFICIENT_STOCK');
    expect(await stockOf()).toBe(5);
  });

  it('returns 404 for an unknown id', async () => {
    expectError(await del(999), 404, 'NOT_FOUND');
  });
});
