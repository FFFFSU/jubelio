import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import { createDb } from '../src/db';
import { sampleProduct, useTestApp } from './helpers';

const { app, db } = useTestApp();

async function createProduct(overrides: Record<string, unknown> = {}) {
  const res = await app.inject({
    method: 'POST',
    url: '/api/products',
    payload: { ...sampleProduct, ...overrides },
  });
  expect(res.statusCode).toBe(201);
  return res.json().data;
}

// Adjustments API arrives in phase 3; seed rows directly to check computed stock and cascades.
function addAdjustment(sku: string, qty: number) {
  return db.none('INSERT INTO adjustment_transactions (sku, qty, amount) VALUES ($1, $2, 0)', [
    sku,
    qty,
  ]);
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

describe('POST /api/products', () => {
  it('creates a product with stock 0', async () => {
    const product = await createProduct();
    expect(product).toEqual({
      ...sampleProduct,
      stock: 0,
      created_at: expect.any(String),
      updated_at: expect.any(String),
    });
  });

  it('defaults description to null', async () => {
    const { description, ...rest } = sampleProduct;
    void description;
    const res = await app.inject({ method: 'POST', url: '/api/products', payload: rest });
    expect(res.json().data.description).toBeNull();
  });

  it('returns 409 on duplicate SKU', async () => {
    await createProduct();
    const res = await app.inject({ method: 'POST', url: '/api/products', payload: sampleProduct });
    expectError(res, 409, 'DUPLICATE_SKU');
  });

  it.each([
    ['missing title', { title: undefined }, 'title'],
    ['blank title', { title: '   ' }, 'title'],
    ['blank sku', { sku: ' ' }, 'sku'],
    ['sku with surrounding spaces', { sku: ' A-1 ' }, 'sku'],
    ['sku too long', { sku: 'x'.repeat(65) }, 'sku'],
    ['negative price', { price: -1 }, 'price'],
    ['price with 3 decimals', { price: 1.999 }, 'price'],
    ['price not a number', { price: 'abc' }, 'price'],
    ['image not a URL', { image: 'not a url' }, 'image'],
    ['unknown field', { color: 'red' }, 'color'],
  ])('returns 400 for %s', async (_name, overrides, field) => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/products',
      payload: { ...sampleProduct, ...overrides },
    });
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(res.json().error.details.fields).toHaveProperty(field);
  });

  it('reports every invalid field at once', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/products', payload: {} });
    expect(Object.keys(res.json().error.details.fields).sort()).toEqual([
      'image',
      'price',
      'sku',
      'title',
    ]);
  });

  it('returns 400 in the error shape for malformed JSON', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/products',
      headers: { 'content-type': 'application/json' },
      payload: '{not json',
    });
    expectError(res, 400, 'BAD_REQUEST');
  });
});

describe('GET /api/products/:sku', () => {
  it('returns details with computed stock', async () => {
    await createProduct();
    await addAdjustment('LAMP-1', 5);
    await addAdjustment('LAMP-1', -2);
    const res = await app.inject({ method: 'GET', url: '/api/products/LAMP-1' });
    expect(res.statusCode).toBe(200);
    expect(res.json().data).toMatchObject({ sku: 'LAMP-1', stock: 3, description: 'Warm light' });
  });

  it('returns 404 for an unknown SKU', async () => {
    expectError(await app.inject({ method: 'GET', url: '/api/products/NOPE' }), 404, 'NOT_FOUND');
  });
});

describe('GET /api/products', () => {
  it('lists only card fields, newest first, 8 per page by default', async () => {
    for (let i = 1; i <= 10; i++) await createProduct({ sku: `P-${i}`, title: `Product ${i}` });
    await addAdjustment('P-10', 4);

    const first = (await app.inject({ method: 'GET', url: '/api/products' })).json();
    expect(first.meta).toEqual({ page: 1, limit: 8, total: 10, hasMore: true });
    expect(first.data).toHaveLength(8);
    expect(first.data[0]).toEqual({
      sku: 'P-10',
      title: 'Product 10',
      image: sampleProduct.image,
      price: 19.99,
      stock: 4,
    });

    const second = (await app.inject({ method: 'GET', url: '/api/products?page=2' })).json();
    expect(second.meta).toEqual({ page: 2, limit: 8, total: 10, hasMore: false });
    expect(second.data.map((p: { sku: string }) => p.sku)).toEqual(['P-2', 'P-1']);
  });

  it.each(['limit=51', 'limit=0', 'page=0', 'page=abc'])('returns 400 for %s', async (qs) => {
    expectError(
      await app.inject({ method: 'GET', url: `/api/products?${qs}` }),
      400,
      'VALIDATION_ERROR',
    );
  });

  it('searches SKU and title case-insensitively', async () => {
    await createProduct({ sku: 'LAMP-1', title: 'Desk Lamp' });
    await createProduct({ sku: 'CHAIR-1', title: 'Office chair' });
    await createProduct({ sku: 'DESK-9', title: 'Standing desk' });

    const skus = async (q: string) =>
      (await app.inject({ method: 'GET', url: `/api/products?q=${encodeURIComponent(q)}` }))
        .json()
        .data.map((p: { sku: string }) => p.sku);

    expect(await skus('desk')).toEqual(['DESK-9', 'LAMP-1']);
    expect(await skus('chair-')).toEqual(['CHAIR-1']);
    expect(await skus('%')).toEqual([]);
  });

  it('matches % and _ literally', async () => {
    await createProduct({ sku: 'A_1', title: '100% cotton' });
    await createProduct({ sku: 'AB1', title: 'Wool' });
    const res = await app.inject({ method: 'GET', url: '/api/products?q=A_1' });
    expect(res.json().data.map((p: { sku: string }) => p.sku)).toEqual(['A_1']);
    const pct = await app.inject({ method: 'GET', url: '/api/products?q=100%25' });
    expect(pct.json().meta.total).toBe(1);
  });
});

describe('PUT /api/products/:sku', () => {
  const update = { title: 'Floor Lamp', image: 'https://example.com/floor.png', price: 49.5 };

  it('updates fields and keeps the SKU', async () => {
    const before = await createProduct();
    await addAdjustment('LAMP-1', 2);
    const res = await app.inject({ method: 'PUT', url: '/api/products/LAMP-1', payload: update });
    expect(res.statusCode).toBe(200);
    const after = res.json().data;
    expect(after).toMatchObject({ ...update, sku: 'LAMP-1', description: null, stock: 2 });
    expect(new Date(after.updated_at).getTime()).toBeGreaterThan(
      new Date(before.updated_at).getTime(),
    );
  });

  it('returns 400 when the body tries to change the SKU', async () => {
    await createProduct();
    const res = await app.inject({
      method: 'PUT',
      url: '/api/products/LAMP-1',
      payload: { ...update, sku: 'NEW-SKU' },
    });
    expectError(res, 400, 'VALIDATION_ERROR');
    expect(res.json().error.details.fields).toHaveProperty('sku');
    expect((await db.one('SELECT sku, title FROM products')).title).toBe('Desk Lamp');
  });

  it('returns 400 for a missing price', async () => {
    await createProduct();
    const { price, ...rest } = update;
    void price;
    const res = await app.inject({ method: 'PUT', url: '/api/products/LAMP-1', payload: rest });
    expectError(res, 400, 'VALIDATION_ERROR');
  });

  it('returns 404 for an unknown SKU', async () => {
    const res = await app.inject({ method: 'PUT', url: '/api/products/NOPE', payload: update });
    expectError(res, 404, 'NOT_FOUND');
  });
});

describe('DELETE /api/products/:sku', () => {
  it('deletes the product and cascades its adjustments', async () => {
    await createProduct();
    await createProduct({ sku: 'OTHER' });
    await addAdjustment('LAMP-1', 3);
    await addAdjustment('OTHER', 1);

    const res = await app.inject({ method: 'DELETE', url: '/api/products/LAMP-1' });
    expect(res.statusCode).toBe(204);
    expect(res.body).toBe('');
    expect((await app.inject({ method: 'GET', url: '/api/products/LAMP-1' })).statusCode).toBe(404);
    expect(await db.map('SELECT sku FROM adjustment_transactions', [], (r) => r.sku)).toEqual([
      'OTHER',
    ]);
  });

  it('returns 404 for an unknown SKU', async () => {
    expectError(
      await app.inject({ method: 'DELETE', url: '/api/products/NOPE' }),
      404,
      'NOT_FOUND',
    );
  });
});

describe('POST /api/products/import', () => {
  const upstream = [
    {
      sku: 'D-1',
      title: 'Mascara',
      description: 'Lashes',
      price: 9.99,
      thumbnail: 'https://cdn/1.png',
    },
    {
      sku: 'D-2',
      title: 'Lipstick',
      description: 'Red',
      price: 12.5,
      thumbnail: 'https://cdn/2.png',
    },
    {
      sku: 'D-3',
      title: 'Perfume',
      description: 'Floral',
      price: 49,
      thumbnail: 'https://cdn/3.png',
    },
  ];

  afterEach(() => vi.restoreAllMocks());

  function mockDummyJson(products: unknown[] = upstream) {
    return vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => Response.json({ products, total: products.length }));
  }

  const runImport = () => app.inject({ method: 'POST', url: '/api/products/import' });

  it('is idempotent: a second run inserts nothing and creates no duplicates', async () => {
    const fetchMock = mockDummyJson();

    const first = await runImport();
    expect(first.statusCode).toBe(200);
    expect(first.json()).toEqual({ data: { inserted: 3, skipped: 0 } });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://dummyjson.com/products?limit=0&select=sku,title,description,price,thumbnail',
      expect.anything(),
    );

    expect((await runImport()).json()).toEqual({ data: { inserted: 0, skipped: 3 } });
    expect(await db.one('SELECT count(*) AS n FROM products')).toEqual({ n: 3 });
  });

  it('maps thumbnail to image and starts stock at 0', async () => {
    mockDummyJson();
    await runImport();
    const res = await app.inject({ method: 'GET', url: '/api/products/D-1' });
    expect(res.json().data).toMatchObject({ image: 'https://cdn/1.png', price: 9.99, stock: 0 });
  });

  it('skips existing SKUs without overwriting them', async () => {
    await createProduct({ sku: 'D-2', title: 'My own lipstick' });
    mockDummyJson();
    expect((await runImport()).json()).toEqual({ data: { inserted: 2, skipped: 1 } });
    expect((await db.one("SELECT title FROM products WHERE sku = 'D-2'")).title).toBe(
      'My own lipstick',
    );
  });

  it('skips malformed upstream rows', async () => {
    mockDummyJson([...upstream, { sku: 'BAD', title: 'No price', thumbnail: 'x' }]);
    expect((await runImport()).json()).toEqual({ data: { inserted: 3, skipped: 1 } });
  });

  it('returns 502 when DummyJSON is unreachable', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('fetch failed'));
    expectError(await runImport(), 502, 'UPSTREAM_UNAVAILABLE');
  });

  it('returns 502 when DummyJSON responds with an error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('oops', { status: 503 }));
    expectError(await runImport(), 502, 'UPSTREAM_UNAVAILABLE');
  });
});

describe('error handling', () => {
  it('returns 404 in the error shape for unknown routes', async () => {
    expectError(await app.inject({ method: 'GET', url: '/api/nope' }), 404, 'NOT_FOUND');
  });

  it('returns 500 without leaking internals when the database fails', async () => {
    const brokenDb = createDb('postgres://postgres:postgres@127.0.0.1:1/none');
    const broken = buildApp(brokenDb, { logger: false });
    const res = await broken.inject({ method: 'GET', url: '/api/products' });
    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
    });
    await broken.close();
    await brokenDb.$pool.end();
  });
});
