import type { Db } from '../db';
import { orderBy, type SortQuery } from '../domain/sorting';

type Conn = Pick<Db, 'one' | 'oneOrNone' | 'any' | 'none'>;

const LIST_COLUMNS = 'id, sku, qty, amount, created_at';
const DETAIL_COLUMNS = `${LIST_COLUMNS}, updated_at`;

export const ADJUSTMENT_SORTS = ['sku', 'created_at'] as const;
export type AdjustmentSort = (typeof ADJUSTMENT_SORTS)[number];
const ADJUSTMENT_SORT_SQL: Record<AdjustmentSort, string> = {
  sku: 'sku',
  created_at: 'created_at',
};

export async function listAdjustments(
  db: Db,
  opts: SortQuery<AdjustmentSort> & { limit: number; offset: number },
) {
  return db.task(async (t) => {
    const rows = await t.any(
      `SELECT ${LIST_COLUMNS} FROM adjustment_transactions
       ${orderBy(ADJUSTMENT_SORT_SQL, opts, 'id DESC', 'id DESC')}
       LIMIT $<limit> OFFSET $<offset>`,
      opts,
    );
    const { total } = await t.one<{ total: number }>(
      'SELECT count(*) AS total FROM adjustment_transactions',
    );
    return { rows, total };
  });
}

export function getAdjustment(db: Conn, id: number) {
  return db.oneOrNone(`SELECT ${DETAIL_COLUMNS} FROM adjustment_transactions WHERE id = $1`, [id]);
}

// --- Used only inside db.tx(); lock order is always product row first, then adjustment row. ---

export function lockProduct(t: Conn, sku: string) {
  return t.oneOrNone<{ price: number }>('SELECT price FROM products WHERE sku = $1 FOR UPDATE', [
    sku,
  ]);
}

export function lockAdjustment(t: Conn, id: number) {
  return t.oneOrNone<{ qty: number }>(
    'SELECT qty FROM adjustment_transactions WHERE id = $1 FOR UPDATE',
    [id],
  );
}

// Unlocked read; safe because an adjustment's sku never changes.
export async function findAdjustmentSku(t: Conn, id: number): Promise<string | null> {
  const row = await t.oneOrNone<{ sku: string }>(
    'SELECT sku FROM adjustment_transactions WHERE id = $1',
    [id],
  );
  return row?.sku ?? null;
}

// Must run after lockProduct: under READ COMMITTED this statement sees every committed change.
export async function currentStock(t: Conn, sku: string): Promise<number> {
  const { stock } = await t.one<{ stock: number }>(
    'SELECT COALESCE(SUM(qty), 0) AS stock FROM adjustment_transactions WHERE sku = $1',
    [sku],
  );
  return stock;
}

export function insertAdjustment(t: Conn, row: { sku: string; qty: number; amount: number }) {
  return t.one(
    `INSERT INTO adjustment_transactions (sku, qty, amount)
     VALUES ($<sku>, $<qty>, $<amount>)
     RETURNING ${DETAIL_COLUMNS}`,
    row,
  );
}

export function updateAdjustment(t: Conn, id: number, qty: number, amount: number) {
  return t.one(
    `UPDATE adjustment_transactions SET qty = $<qty>, amount = $<amount>, updated_at = now()
     WHERE id = $<id>
     RETURNING ${DETAIL_COLUMNS}`,
    { id, qty, amount },
  );
}

export function deleteAdjustment(t: Conn, id: number) {
  return t.none('DELETE FROM adjustment_transactions WHERE id = $1', [id]);
}
