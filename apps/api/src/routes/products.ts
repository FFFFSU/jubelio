import type { FastifyInstance } from 'fastify';
import type { Db } from '../db';
import { hasAtMostTwoDecimals } from '../domain/amount';
import { pageMeta, pageOffset, pageQuerySchema, type PageQuery } from '../domain/pagination';
import { sortQuerySchema, type SortQuery } from '../domain/sorting';
import { AppError, notFound, validationError } from '../errors';
import * as sql from '../sql/products';

const DUMMYJSON_URL =
  'https://dummyjson.com/products?limit=0&select=sku,title,description,price,thumbnail,category';

const TRIMMED = '^\\S(.*\\S)?$';
const skuSchema = { type: 'string', minLength: 1, maxLength: 64, pattern: TRIMMED };
const CATEGORY_MAX = 64;
const categorySchema = { type: 'string', minLength: 1, maxLength: CATEGORY_MAX, pattern: TRIMMED };
const fieldSchemas = {
  title: { type: 'string', minLength: 1, pattern: TRIMMED },
  image: { type: 'string', format: 'uri' },
  price: { type: 'number', minimum: 0, maximum: 9999999999.99 },
  description: { type: ['string', 'null'] },
  category: { ...categorySchema, type: ['string', 'null'] },
};
const skuParams = { type: 'object', required: ['sku'], properties: { sku: { type: 'string' } } };

interface ProductBody {
  title: string;
  image: string;
  price: number;
  description?: string | null;
  category?: string | null;
}
interface ListQuery extends PageQuery, SortQuery<sql.ProductSort> {
  q?: string;
  category?: string[];
  uncategorized?: boolean;
}
interface SkuParams {
  sku: string;
}

function toFields(body: ProductBody): sql.ProductFields {
  if (!hasAtMostTwoDecimals(body.price)) {
    throw validationError('price', {
      code: 'TOO_MANY_DECIMALS',
      message: 'must have at most 2 decimal places',
      params: { max: 2 },
    });
  }
  return { ...body, description: body.description ?? null, category: body.category ?? null };
}

function productNotFound(sku: string): AppError {
  return notFound(`Product "${sku}" not found`);
}

export function productRoutes(app: FastifyInstance, db: Db) {
  app.get<{ Querystring: ListQuery }>(
    '/products',
    {
      schema: {
        querystring: pageQuerySchema(8, {
          q: { type: 'string', maxLength: 100 },
          // Repeat to select several: ?category=a&category=b. A single value is coerced to an array.
          category: { type: 'array', maxItems: 50, items: categorySchema },
          uncategorized: { type: 'boolean' },
          ...sortQuerySchema(sql.PRODUCT_SORTS),
        }),
      },
    },
    async (req) => {
      const { page, limit, category, uncategorized, sort, order } = req.query;
      const q = req.query.q?.trim() || undefined;
      const { rows, total } = await sql.listProducts(db, {
        limit,
        offset: pageOffset(req.query),
        q,
        categories: category,
        uncategorized,
        sort,
        order,
      });
      return { data: rows, meta: pageMeta(page, limit, total) };
    },
  );

  // Not under /products: a static /products/categories would shadow a product with that SKU.
  app.get('/categories', async () => ({ data: await sql.listCategories(db) }));

  app.get<{ Params: SkuParams }>(
    '/products/:sku',
    { schema: { params: skuParams } },
    async (req) => {
      const product = await sql.getProduct(db, req.params.sku);
      if (!product) throw productNotFound(req.params.sku);
      return { data: product };
    },
  );

  app.post<{ Body: ProductBody & { sku: string } }>(
    '/products',
    {
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['sku', 'title', 'image', 'price'],
          properties: { sku: skuSchema, ...fieldSchemas },
        },
      },
    },
    async (req, reply) => {
      const { sku } = req.body;
      try {
        const product = await sql.createProduct(db, { sku, ...toFields(req.body) });
        return reply.status(201).send({ data: product });
      } catch (err) {
        if ((err as { code?: string }).code === '23505') {
          throw new AppError(409, 'DUPLICATE_SKU', `A product with SKU "${sku}" already exists`);
        }
        throw err;
      }
    },
  );

  app.put<{ Params: SkuParams; Body: ProductBody }>(
    '/products/:sku',
    {
      schema: {
        params: skuParams,
        // additionalProperties: false is what rejects `sku` here: it can never change.
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['title', 'image', 'price'],
          properties: fieldSchemas,
        },
      },
    },
    async (req) => {
      const product = await sql.updateProduct(db, req.params.sku, toFields(req.body));
      if (!product) throw productNotFound(req.params.sku);
      return { data: product };
    },
  );

  app.delete<{ Params: SkuParams }>(
    '/products/:sku',
    { schema: { params: skuParams } },
    async (req, reply) => {
      const deleted = await sql.deleteProduct(db, req.params.sku);
      if (!deleted) throw productNotFound(req.params.sku);
      return reply.status(204).send();
    },
  );

  app.post('/products/import', async (req) => {
    const fetched = await fetchDummyJsonProducts(req.log);
    const valid = fetched.filter(isImportable).map((p): sql.NewProduct => ({
      sku: p.sku,
      title: p.title,
      image: p.thumbnail,
      price: p.price,
      description: p.description ?? null,
      category: importableCategory(p.category),
    }));
    const inserted = await sql.insertProductsSkippingExisting(db, valid);
    // Skipped = already existed, or malformed upstream rows we refused to insert.
    return { data: { inserted, skipped: fetched.length - inserted } };
  });
}

interface DummyJsonProduct {
  sku: string;
  title: string;
  description?: string | null;
  price: number;
  thumbnail: string;
  category?: unknown;
}

async function fetchDummyJsonProducts(log: FastifyInstance['log']): Promise<unknown[]> {
  const unavailable = () =>
    new AppError(
      502,
      'UPSTREAM_UNAVAILABLE',
      'Could not load products from DummyJSON. Try again later.',
    );
  let payload: unknown;
  try {
    const res = await fetch(DUMMYJSON_URL, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`DummyJSON responded with ${res.status}`);
    payload = await res.json();
  } catch (err) {
    log.warn({ err }, 'DummyJSON import failed');
    throw unavailable();
  }
  const products = (payload as { products?: unknown } | null)?.products;
  if (!Array.isArray(products)) {
    log.warn('DummyJSON returned an unexpected payload');
    throw unavailable();
  }
  return products;
}

function isImportable(p: unknown): p is DummyJsonProduct {
  const r = p as Partial<DummyJsonProduct> | null;
  return (
    typeof r?.sku === 'string' &&
    r.sku.trim() === r.sku &&
    r.sku.length > 0 &&
    r.sku.length <= 64 &&
    typeof r.title === 'string' &&
    r.title.trim().length > 0 &&
    typeof r.price === 'number' &&
    r.price >= 0 &&
    typeof r.thumbnail === 'string' &&
    (r.description == null || typeof r.description === 'string')
  );
}

// A bad upstream category shouldn't drop the product: store it as uncategorized instead.
function importableCategory(category: unknown): string | null {
  return typeof category === 'string' &&
    category.length > 0 &&
    category.length <= CATEGORY_MAX &&
    category.trim() === category
    ? category
    : null;
}
