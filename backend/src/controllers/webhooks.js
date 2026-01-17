import { query } from '../db.js';
import { errorResponse, isoNow } from '../utils.js';
import { enqueueDeliverWebhook } from '../queues.js';

export async function listWebhookLogs(req, res) {
  const merchant = req.merchant;
  const limit = Math.min(parseInt(req.query.limit || '10', 10), 100);
  const offset = parseInt(req.query.offset || '0', 10);
  const rows = await query(
    `SELECT id, event, status, attempts, created_at, last_attempt_at, response_code
     FROM webhook_logs WHERE merchant_id=$1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
    [merchant.id, limit, offset]
  );
  const total = await query('SELECT COUNT(*) FROM webhook_logs WHERE merchant_id=$1', [merchant.id]);
  res.status(200).json({ data: rows.rows, total: parseInt(total.rows[0].count || '0', 10), limit, offset });
}

export async function retryWebhook(req, res) {
  const merchant = req.merchant;
  const { webhook_id } = req.params;
  const r = await query('SELECT * FROM webhook_logs WHERE id=$1 AND merchant_id=$2', [webhook_id, merchant.id]);
  if (r.rowCount === 0) return res.status(404).json(errorResponse('NOT_FOUND_ERROR', 'Webhook log not found'));
  const log = r.rows[0];
  await query("UPDATE webhook_logs SET status='pending', attempts=0, next_retry_at=NULL WHERE id=$1", [webhook_id]);
  await enqueueDeliverWebhook(merchant.id, log.event, log.payload);
  res.status(200).json({ id: webhook_id, status: 'pending', message: 'Webhook retry scheduled' });
}

export async function getWebhookConfig(req, res) {
  const merchant = req.merchant;
  const r = await query('SELECT webhook_url, webhook_secret FROM merchants WHERE id=$1', [merchant.id]);
  const m = r.rows[0] || {};
  res.status(200).json({ webhook_url: m.webhook_url || null, webhook_secret: m.webhook_secret || null });
}

export async function updateWebhookConfig(req, res) {
  const merchant = req.merchant;
  const { webhook_url, regenerate } = req.body || {};
  let secret = null;
  if ((regenerate || '').toString().toLowerCase() === 'true') {
    // simple secret generator
    const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let s = '';
    for (let i = 0; i < 32; i++) s += chars[Math.floor(Math.random() * chars.length)];
    secret = s;
  }
  await query(
    'UPDATE merchants SET webhook_url=COALESCE($2, webhook_url), webhook_secret=COALESCE($3, webhook_secret), updated_at=$4 WHERE id=$1',
    [merchant.id, webhook_url || null, secret, isoNow()]
  );
  const r = await query('SELECT webhook_url, webhook_secret FROM merchants WHERE id=$1', [merchant.id]);
  const m = r.rows[0] || {};
  res.status(200).json({ webhook_url: m.webhook_url || null, webhook_secret: m.webhook_secret || null });
}

export async function sendTestWebhook(req, res) {
  const merchant = req.merchant;
  const payload = { event: 'payment.success', timestamp: Math.floor(Date.now()/1000), data: { payment: { id: 'pay_test', order_id: 'order_test', amount: 100, currency: 'INR', method: 'upi', status: 'success', created_at: isoNow() } } };
  await enqueueDeliverWebhook(merchant.id, 'payment.success', payload);
  res.status(200).json({ scheduled: true });
}
