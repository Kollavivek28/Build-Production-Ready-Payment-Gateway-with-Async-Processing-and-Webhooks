import { query } from '../db.js';
import { errorResponse, generateId, isoNow } from '../utils.js';
import { enqueueProcessRefund, enqueueDeliverWebhook } from '../queues.js';

export async function createRefund(req, res) {
  const merchant = req.merchant;
  const { payment_id } = req.params;
  const { amount, reason } = req.body || {};
  if (!Number.isInteger(amount) || amount <= 0) {
    return res.status(400).json(errorResponse('BAD_REQUEST_ERROR', 'Refund amount invalid'));
  }
  const pr = await query('SELECT * FROM payments WHERE id=$1 AND merchant_id=$2', [payment_id, merchant.id]);
  if (pr.rowCount === 0) return res.status(404).json(errorResponse('NOT_FOUND_ERROR', 'Payment not found'));
  const payment = pr.rows[0];
  if (payment.status !== 'success') {
    return res.status(400).json(errorResponse('BAD_REQUEST_ERROR', 'Only successful payments refundable'));
  }
  // Sum existing refunds (pending or processed)
  const rr = await query("SELECT COALESCE(SUM(amount),0) AS total FROM refunds WHERE payment_id=$1 AND merchant_id=$2", [payment_id, merchant.id]);
  const totalRefunded = parseInt(rr.rows[0].total || '0', 10);
  const available = payment.amount - totalRefunded;
  if (amount > available) {
    return res.status(400).json(errorResponse('BAD_REQUEST_ERROR', 'Refund amount exceeds available amount'));
  }
  const id = await generateId('rfnd_', 'refunds');
  const now = isoNow();
  await query(
    `INSERT INTO refunds (id, payment_id, merchant_id, amount, reason, status, created_at)
     VALUES ($1,$2,$3,$4,$5,'pending',$6)`,
    [id, payment_id, merchant.id, amount, reason || null, now]
  );
  await enqueueDeliverWebhook(merchant.id, 'refund.created', { event: 'refund.created', timestamp: Math.floor(Date.now()/1000), data: { refund: { id, payment_id, amount, reason: reason || null, status: 'pending', created_at: now } } });
  await enqueueProcessRefund(id);
  res.status(201).json({ id, payment_id, amount, reason: reason || null, status: 'pending', created_at: now });
}

export async function getRefund(req, res) {
  const merchant = req.merchant;
  const { refund_id } = req.params;
  const rr = await query('SELECT * FROM refunds WHERE id=$1 AND merchant_id=$2', [refund_id, merchant.id]);
  if (rr.rowCount === 0) return res.status(404).json(errorResponse('NOT_FOUND_ERROR', 'Refund not found'));
  const r = rr.rows[0];
  res.status(200).json({
    id: r.id,
    payment_id: r.payment_id,
    amount: r.amount,
    reason: r.reason || null,
    status: r.status,
    created_at: r.created_at,
    processed_at: r.processed_at || null
  });
}
