import { pgp, type Db } from '../db';
import { orderBy, type SortQuery } from '../domain/sorting';

export interface ProductFields {
  title: string;
  image: string;
  price: number;
  description: string | null;
  category: string | null;
}

export interface NewProduct extends ProductFields {
  sku: string;
}

const STOCK = '(SELECT COALESCE(SUM(a.qty), 0) FROM adjustment_transactions a WHERE a.sku = p.sku)';
const DETAIL_COLUMNS = `p.sku, p.title, p.image, p.price, p.description, p.category, ${STOCK} AS stock, p.created_at, p.updated_at`;

function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}

export const PRODUCT_SORTS = ['created_at', 'sku', 'title', 'price', 'stock'] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];
const PRODUCT_SORT_SQL: Record<ProductSort, string> = {
  created_at: 'p.created_at',
  sku: 'p.sku',
  title: 'lower(p.title)',
  price: 'p.price',
  stock: 'stock', // the select-list alias of the computed stock
};

export interface ProductListFilter {
  q?: string;
  categories?: string[];
  uncategorized?: boolean;
}

// "rol 192" → ['%rol%', '%192%']. Each word must appear in the SKU or the title.
function searchPatterns(q: string | undefined): string[] {
  return (q ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => `%${escapeLike(word)}%`);
}

// Search AND (any checked category OR uncategorized). No categories checked means no category filter.
function listWhere({ q, categories = [], uncategorized }: ProductListFilter): string {
  const conditions: string[] = [];
  // pg-promise index into the patterns array: $<patterns.0>, $<patterns.1>, ...
  searchPatterns(q).forEach((_, i) =>
    conditions.push(`(p.sku ILIKE $<patterns.${i}> OR p.title ILIKE $<patterns.${i}>)`),
  );
  const anyOf: string[] = [];
  if (categories.length > 0) anyOf.push('p.category IN ($<categories:csv>)');
  if (uncategorized) anyOf.push('p.category IS NULL');
  if (anyOf.length > 0) conditions.push(`(${anyOf.join(' OR ')})`);
  return conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
}

export async function listProducts(
  db: Db,
  opts: ProductListFilter & SortQuery<ProductSort> & { limit: number; offset: number },
) {
  const where = listWhere(opts);
  const params = { ...opts, patterns: searchPatterns(opts.q) };
  return db.task(async (t) => {
    const rows = await t.any(
      `SELECT p.sku, p.title, p.image, p.price, p.category, ${STOCK} AS stock
       FROM products p ${where}
       ${orderBy(PRODUCT_SORT_SQL, opts, 'p.id DESC', 'p.id DESC')}
       LIMIT $<limit> OFFSET $<offset>`,
      params,
    );
    const { total } = await t.one<{ total: number }>(
      `SELECT count(*) AS total FROM products p ${where}`,
      params,
    );
    return { rows, total };
  });
}

export function listCategories(db: Db) {
  return db.any<{ category: string | null; count: number }>(
    `SELECT category, count(*) AS count FROM products GROUP BY category ORDER BY category NULLS LAST`,
  );
}

export function getProduct(db: Db, sku: string) {
  return db.oneOrNone(`SELECT ${DETAIL_COLUMNS} FROM products p WHERE p.sku = $1`, [sku]);
}

export function createProduct(db: Db, product: NewProduct) {
  return db.one(
    `INSERT INTO products AS p (sku, title, image, price, description, category)
     VALUES ($<sku>, $<title>, $<image>, $<price>, $<description>, $<category>)
     RETURNING ${DETAIL_COLUMNS}`,
    product,
  );
}

export function updateProduct(db: Db, sku: string, fields: ProductFields) {
  return db.oneOrNone(
    `UPDATE products p
     SET title = $<title>, image = $<image>, price = $<price>, description = $<description>,
         category = $<category>,
         updated_at = now()
     WHERE p.sku = $<sku>
     RETURNING ${DETAIL_COLUMNS}`,
    { ...fields, sku },
  );
}

export function deleteProduct(db: Db, sku: string): Promise<number> {
  return db.result('DELETE FROM products WHERE sku = $1', [sku], (r) => r.rowCount);
}

const importColumns = new pgp.helpers.ColumnSet(
  ['sku', 'title', 'image', 'price', 'description', 'category'],
  {
    table: 'products',
  },
);

// One statement; ON CONFLICT makes re-imports (and concurrent imports) skip existing SKUs.
export async function insertProductsSkippingExisting(
  db: Db,
  products: NewProduct[],
): Promise<number> {
  if (products.length === 0) return 0;
  const rows = await db.any(
    `${pgp.helpers.insert(products, importColumns)} ON CONFLICT (sku) DO NOTHING RETURNING sku`,
  );
  return rows.length;
}
