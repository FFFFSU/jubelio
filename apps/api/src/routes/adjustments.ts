import type { FastifyInstance } from 'fastify';
import type { Db } from '../db';
import { calculateAmount } from '../domain/amount';
import { pageMeta, pageOffset, pageQuerySchema, type PageQuery } from '../domain/pagination';
import { sortQuerySchema, type SortQuery } from '../domain/sorting';
import { AppError, notFound, validationError } from '../errors';
import * as sql from '../sql/adjustments';

const MAX_QTY = 1_000_000;
const MAX_AMOUNT = 1e12; // numeric(14,2) holds values below 10^12

const qtySchema = { type: 'integer', minimum: -MAX_QTY, maximum: MAX_QTY };
const idParams = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'integer', minimum: 1 } },
};

interface IdParams {
  id: number;
}

function checkQty(qty: number): void {
  if (qty === 0)
    throw validationError('qty', { code: 'MUST_NOT_BE_ZERO', message: 'must not be 0' });
}

function adjustmentNotFound(id: number): AppError {
  return notFound(`Adjustment ${id} not found`);
}

function assertStockStaysNonNegative(sku: string, stock: number, change: number): void {
  if (stock + change < 0) {
    throw new AppError(
      422,
      'INSUFFICIENT_STOCK',
      `Not enough stock for "${sku}": current stock is ${stock}, this change would make it ${stock + change}.`,
      { sku, stock, change },
    );
  }
}

function amountFor(price: number, qty: number): number {
  const amount = calculateAmount(price, qty);
  if (Math.abs(amount) >= MAX_AMOUNT) {
    throw new AppError(
      400,
      'AMOUNT_OUT_OF_RANGE',
      'price × qty is too large to store. Use a smaller quantity.',
      { fields: { qty: { code: 'AMOUNT_TOO_LARGE', message: 'makes the amount too large' } } },
    );
  }
  return amount;
}

export function adjustmentRoutes(app: FastifyInstance, db: Db) {
  app.get<{ Querystring: PageQuery & SortQuery<sql.AdjustmentSort> }>(
    '/adjustments',
    { schema: { querystring: pageQuerySchema(10, sortQuerySchema(sql.ADJUSTMENT_SORTS)) } },
    async (req) => {
      const { page, limit, sort, order } = req.query;
      const { rows, total } = await sql.listAdjustments(db, {
        limit,
        offset: pageOffset(req.query),
        sort,
        order,
      });
      return { data: rows, meta: pageMeta(page, limit, total) };
    },
  );

  app.get<{ Params: IdParams }>(
    '/adjustments/:id',
    { schema: { params: idParams } },
    async (req) => {
      const adjustment = await sql.getAdjustment(db, req.params.id);
      if (!adjustment) throw adjustmentNotFound(req.params.id);
      return { data: adjustment };
    },
  );

  app.post<{ Body: { sku: string; qty: number } }>(
    '/adjustments',
    {
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['sku', 'qty'],
          properties: { sku: { type: 'string', minLength: 1 }, qty: qtySchema },
        },
      },
    },
    async (req, reply) => {
      const { sku, qty } = req.body;
      checkQty(qty);
      const created = await db.tx(async (t) => {
        const product = await sql.lockProduct(t, sku);
        if (!product) throw notFound(`Product "${sku}" not found`);
        assertStockStaysNonNegative(sku, await sql.currentStock(t, sku), qty);
        return sql.insertAdjustment(t, { sku, qty, amount: amountFor(product.price, qty) });
      });
      return reply.status(201).send({ data: created });
    },
  );

  app.put<{ Params: IdParams; Body: { qty: number } }>(
    '/adjustments/:id',
    {
      schema: {
        params: idParams,
        body: {
          type: 'object',
          additionalProperties: false,
          required: ['qty'],
          properties: { qty: qtySchema },
        },
      },
    },
    async (req) => {
      const { id } = req.params;
      const { qty } = req.body;
      checkQty(qty);
      const updated = await db.tx(async (t) => {
        const sku = await sql.findAdjustmentSku(t, id);
        if (!sku) throw adjustmentNotFound(id);
        const product = await sql.lockProduct(t, sku);
        // Re-read qty under the lock: a concurrent update may have changed it, or a delete removed it.
        const adjustment = await sql.lockAdjustment(t, id);
        if (!product || !adjustment) throw adjustmentNotFound(id);
        assertStockStaysNonNegative(sku, await sql.currentStock(t, sku), qty - adjustment.qty);
        return sql.updateAdjustment(t, id, qty, amountFor(product.price, qty));
      });
      return { data: updated };
    },
  );

  app.delete<{ Params: IdParams }>(
    '/adjustments/:id',
    { schema: { params: idParams } },
    async (req, reply) => {
      const { id } = req.params;
      await db.tx(async (t) => {
        const sku = await sql.findAdjustmentSku(t, id);
        if (!sku) throw adjustmentNotFound(id);
        const product = await sql.lockProduct(t, sku);
        const adjustment = await sql.lockAdjustment(t, id);
        if (!product || !adjustment) throw adjustmentNotFound(id);
        assertStockStaysNonNegative(sku, await sql.currentStock(t, sku), -adjustment.qty);
        await sql.deleteAdjustment(t, id);
      });
      return reply.status(204).send();
    },
  );
}
