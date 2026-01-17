import { query } from '../db.js';
import { generateId, errorResponse, isoNow } from '../utils.js';

export async function createOrder(req, res) {
  const merchant = req.merchant;
  const { amount, currency = 'INR', receipt = null, notes = {} } = req.body || {};
  if (!Number.isInteger(amount) || amount < 100) {
    return res.status(400).json(errorResponse('BAD_REQUEST_ERROR', 'amount must be at least 100'));
  }
  const id = await generateId('order_', 'orders');
  const now = isoNow();
  await query(
    `INSERT INTO orders (id, merchant_id, amount, currency, receipt, notes, status, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,'created',$7,$7)`,
    [id, merchant.id, amount, currency, receipt, notes, now]
  );
  const order = {
    id,
    merchant_id: merchant.id,
    amount,
    currency,
    receipt,
    notes,
    status: 'created',
    created_at: now
  };
  res.status(201).json(order);
}

export async function getOrder(req, res) {
  const merchant = req.merchant;
  const { order_id } = req.params;
  const r = await query('SELECT * FROM orders WHERE id=$1 AND merchant_id=$2', [order_id, merchant.id]);
  if (r.rowCount === 0) {
    return res.status(404).json(errorResponse('NOT_FOUND_ERROR', 'Order not found'));
  }
  const o = r.rows[0];
  res.status(200).json({
    id: o.id,
    merchant_id: o.merchant_id,
    amount: o.amount,
    currency: o.currency,
    receipt: o.receipt,
    notes: o.notes || {},
    status: o.status,
    created_at: o.created_at,
    updated_at: o.updated_at
  });
}

export async function getOrderPublic(req, res) {
  const { order_id } = req.params;
  const r = await query('SELECT id, amount, currency, status FROM orders WHERE id=$1', [order_id]);
  if (r.rowCount === 0) {
    return res.status(404).json(errorResponse('NOT_FOUND_ERROR', 'Order not found'));
  }
  const o = r.rows[0];
  res.status(200).json({ id: o.id, amount: o.amount, currency: o.currency, status: o.status });
}
