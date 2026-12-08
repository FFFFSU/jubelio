import { pgp, type Db } from '../db';

export interface ProductFields {
  title: string;
  image: string;
  price: number;
  description: string | null;
}

export interface NewProduct extends ProductFields {
  sku: string;
}

const STOCK = '(SELECT COALESCE(SUM(a.qty), 0) FROM adjustment_transactions a WHERE a.sku = p.sku)';
const DETAIL_COLUMNS = `p.sku, p.title, p.image, p.price, p.description, ${STOCK} AS stock, p.created_at, p.updated_at`;

function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}

export async function listProducts(db: Db, opts: { limit: number; offset: number; q?: string }) {
  const where = opts.q ? 'WHERE p.sku ILIKE $<pattern> OR p.title ILIKE $<pattern>' : '';
  const params = { ...opts, pattern: opts.q ? `%${escapeLike(opts.q)}%` : null };
  return db.task(async (t) => {
    const rows = await t.any(
      `SELECT p.sku, p.title, p.image, p.price, ${STOCK} AS stock
       FROM products p ${where}
       ORDER BY p.id DESC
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

export function getProduct(db: Db, sku: string) {
  return db.oneOrNone(`SELECT ${DETAIL_COLUMNS} FROM products p WHERE p.sku = $1`, [sku]);
}

export function createProduct(db: Db, product: NewProduct) {
  return db.one(
    `INSERT INTO products AS p (sku, title, image, price, description)
     VALUES ($<sku>, $<title>, $<image>, $<price>, $<description>)
     RETURNING ${DETAIL_COLUMNS}`,
    product,
  );
}

export function updateProduct(db: Db, sku: string, fields: ProductFields) {
  return db.oneOrNone(
    `UPDATE products p
     SET title = $<title>, image = $<image>, price = $<price>, description = $<description>,
         updated_at = now()
     WHERE p.sku = $<sku>
     RETURNING ${DETAIL_COLUMNS}`,
    { ...fields, sku },
  );
}

export function deleteProduct(db: Db, sku: string): Promise<number> {
  return db.result('DELETE FROM products WHERE sku = $1', [sku], (r) => r.rowCount);
}

const importColumns = new pgp.helpers.ColumnSet(['sku', 'title', 'image', 'price', 'description'], {
  table: 'products',
});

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
