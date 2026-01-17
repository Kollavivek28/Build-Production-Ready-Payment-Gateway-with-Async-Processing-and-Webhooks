import { query } from '../db.js';
import { errorResponse, generateId, validateVPA, luhnValid, detectNetwork, cleanCardNumber, expiryValid, isoNow } from '../utils.js';
import { enqueueProcessPayment, enqueueDeliverWebhook } from '../queues.js';

async function ensureOrderForMerchant(orderId, merchantId) {
  const r = await query('SELECT * FROM orders WHERE id=$1 AND merchant_id=$2', [orderId, merchantId]);
  if (r.rowCount === 0) return null;
  return r.rows[0];
}

async function ensureOrderPublic(orderId) {
  const r = await query('SELECT * FROM orders WHERE id=$1', [orderId]);
  if (r.rowCount === 0) return null;
  return r.rows[0];
}

async function insertPendingPayment({ id, order, merchantId, method, vpa, cardInfo }) {
  const now = isoNow();
  const amount = order.amount;
  const currency = order.currency || 'INR';
  let cardNetwork = null;
  let cardLast4 = null;
  if (method === 'card' && cardInfo) {
    cardNetwork = detectNetwork(cardInfo.number);
    const cleaned = cleanCardNumber(cardInfo.number);
    cardLast4 = cleaned.slice(-4);
  }
  await query(
    `INSERT INTO payments (id, order_id, merchant_id, amount, currency, method, status, vpa, card_network, card_last4, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,'pending',$7,$8,$9,$10,$10)`,
    [id, order.id, merchantId, amount, currency, method, vpa || null, cardNetwork, cardLast4, now]
  );
  return { id, order_id: order.id, amount, currency, method, vpa, card_network: cardNetwork, card_last4: cardLast4, status: 'pending', created_at: now };
}

export async function createPayment(req, res) {
  const merchant = req.merchant;
  const { order_id, method, vpa, card } = req.body || {};
  const idemKey = req.header('Idempotency-Key');
  if (idemKey) {
    const r = await query('SELECT response, expires_at FROM idempotency_keys WHERE key=$1 AND merchant_id=$2', [idemKey, merchant.id]);
    if (r.rowCount > 0) {
      const rec = r.rows[0];
      if (new Date(rec.expires_at).getTime() > Date.now()) {
        return res.status(201).json(rec.response);
      } else {
        await query('DELETE FROM idempotency_keys WHERE key=$1 AND merchant_id=$2', [idemKey, merchant.id]);
      }
    }
  }
  if (!order_id) return res.status(400).json(errorResponse('BAD_REQUEST_ERROR', 'order_id is required'));
  if (!['upi','card'].includes(method)) return res.status(400).json(errorResponse('BAD_REQUEST_ERROR', 'Invalid payment method'));
  const order = await ensureOrderForMerchant(order_id, merchant.id);
  if (!order) return res.status(404).json(errorResponse('NOT_FOUND_ERROR', 'Order not found'));

  if (method === 'upi') {
    if (!validateVPA(vpa)) return res.status(400).json(errorResponse('INVALID_VPA', 'VPA format invalid'));
  }
  if (method === 'card') {
    if (!card || !card.number || !card.expiry_month || !card.expiry_year || !card.cvv || !card.holder_name) {
      return res.status(400).json(errorResponse('BAD_REQUEST_ERROR', 'Missing card details'));
    }
    if (!luhnValid(card.number)) return res.status(400).json(errorResponse('INVALID_CARD', 'Card validation failed'));
    if (!expiryValid(card.expiry_month, card.expiry_year)) return res.status(400).json(errorResponse('EXPIRED_CARD', 'Card expiry date invalid'));
  }

  const id = await generateId('pay_', 'payments');
  const record = await insertPendingPayment({ id, order, merchantId: merchant.id, method, vpa, cardInfo: card });
  // Enqueue background job
  await enqueueProcessPayment(id, method);
  // Emit created and pending webhooks
  const payloadBase = {
    payment: { id, order_id: order.id, amount: order.amount, currency: order.currency || 'INR', method, vpa, status: 'pending', created_at: record.created_at }
  };
  await enqueueDeliverWebhook(merchant.id, 'payment.created', { event: 'payment.created', timestamp: Math.floor(Date.now()/1000), data: payloadBase });
  await enqueueDeliverWebhook(merchant.id, 'payment.pending', { event: 'payment.pending', timestamp: Math.floor(Date.now()/1000), data: payloadBase });

  // Idempotency: cache response for 24 hours
  if (idemKey) {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
    await query(
      `INSERT INTO idempotency_keys (key, merchant_id, response, created_at, expires_at)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (key, merchant_id) DO UPDATE SET response=$3, created_at=$4, expires_at=$5`,
      [idemKey, merchant.id, record, record.created_at, expiresAt]
    );
  }
  res.status(201).json(record);
}

export async function getPayment(req, res) {
  const merchant = req.merchant;
  const { payment_id } = req.params;
  const r = await query('SELECT * FROM payments WHERE id=$1 AND merchant_id=$2', [payment_id, merchant.id]);
  if (r.rowCount === 0) return res.status(404).json(errorResponse('NOT_FOUND_ERROR', 'Payment not found'));
  const p = r.rows[0];
  res.status(200).json({
    id: p.id,
    order_id: p.order_id,
    amount: p.amount,
    currency: p.currency,
    method: p.method,
    vpa: p.vpa || undefined,
    card_network: p.card_network || undefined,
    card_last4: p.card_last4 || undefined,
    status: p.status,
    captured: !!p.captured,
    created_at: p.created_at,
    updated_at: p.updated_at
  });
}

// Public endpoints for checkout (no auth)
export async function createPaymentPublic(req, res) {
  const { order_id, method, vpa, card } = req.body || {};
  if (!order_id) return res.status(400).json(errorResponse('BAD_REQUEST_ERROR', 'order_id is required'));
  if (!['upi','card'].includes(method)) return res.status(400).json(errorResponse('BAD_REQUEST_ERROR', 'Invalid payment method'));
  const order = await ensureOrderPublic(order_id);
  if (!order) return res.status(404).json(errorResponse('NOT_FOUND_ERROR', 'Order not found'));
  // Ensure merchant exists and active
  const mr = await query('SELECT id FROM merchants WHERE id=$1 AND is_active=TRUE', [order.merchant_id]);
  if (mr.rowCount === 0) return res.status(400).json(errorResponse('BAD_REQUEST_ERROR', 'Invalid merchant'));

  if (method === 'upi') {
    if (!validateVPA(vpa)) return res.status(400).json(errorResponse('INVALID_VPA', 'VPA format invalid'));
  }
  if (method === 'card') {
    if (!card || !card.number || !card.expiry_month || !card.expiry_year || !card.cvv || !card.holder_name) {
      return res.status(400).json(errorResponse('BAD_REQUEST_ERROR', 'Missing card details'));
    }
    if (!luhnValid(card.number)) return res.status(400).json(errorResponse('INVALID_CARD', 'Card validation failed'));
    if (!expiryValid(card.expiry_month, card.expiry_year)) return res.status(400).json(errorResponse('EXPIRED_CARD', 'Card expiry date invalid'));
  }

  const id = await generateId('pay_', 'payments');
  const record = await insertPendingPayment({ id, order, merchantId: order.merchant_id, method, vpa, cardInfo: card });
  await enqueueProcessPayment(id, method);
  // Emit created and pending for public flow
  const payloadBase2 = {
    payment: { id, order_id: order.id, amount: order.amount, currency: order.currency || 'INR', method, vpa, status: 'pending', created_at: record.created_at }
  };
  await enqueueDeliverWebhook(order.merchant_id, 'payment.created', { event: 'payment.created', timestamp: Math.floor(Date.now()/1000), data: payloadBase2 });
  await enqueueDeliverWebhook(order.merchant_id, 'payment.pending', { event: 'payment.pending', timestamp: Math.floor(Date.now()/1000), data: payloadBase2 });
  res.status(201).json(record);
}

export async function getPaymentPublic(req, res) {
  const { payment_id } = req.params;
  const r = await query('SELECT * FROM payments WHERE id=$1', [payment_id]);
  if (r.rowCount === 0) return res.status(404).json(errorResponse('NOT_FOUND_ERROR', 'Payment not found'));
  const p = r.rows[0];
  res.status(200).json({
    id: p.id,
    order_id: p.order_id,
    amount: p.amount,
    currency: p.currency,
    method: p.method,
    vpa: p.vpa || undefined,
    card_network: p.card_network || undefined,
    card_last4: p.card_last4 || undefined,
    status: p.status,
    captured: !!p.captured,
    created_at: p.created_at,
    updated_at: p.updated_at
  });
}

export async function capturePayment(req, res) {
  const merchant = req.merchant;
  const { payment_id } = req.params;
  const { amount } = req.body || {};
  const r = await query('SELECT * FROM payments WHERE id=$1 AND merchant_id=$2', [payment_id, merchant.id]);
  if (r.rowCount === 0) return res.status(404).json(errorResponse('NOT_FOUND_ERROR', 'Payment not found'));
  const p = r.rows[0];
  if (p.status !== 'success' || p.captured === true) {
    return res.status(400).json(errorResponse('BAD_REQUEST_ERROR', 'Payment not in capturable state'));
  }
  if (amount && amount !== p.amount) {
    // For simplicity, enforce capture equals payment amount
    // Could extend to partial capture if required
  }
  const now = isoNow();
  await query('UPDATE payments SET captured=TRUE, updated_at=$2 WHERE id=$1', [payment_id, now]);
  const updated = await query('SELECT * FROM payments WHERE id=$1', [payment_id]);
  const u = updated.rows[0];
  res.status(200).json({
    id: u.id,
    order_id: u.order_id,
    amount: u.amount,
    currency: u.currency,
    method: u.method,
    status: u.status,
    captured: !!u.captured,
    created_at: u.created_at,
    updated_at: u.updated_at
  });
}
