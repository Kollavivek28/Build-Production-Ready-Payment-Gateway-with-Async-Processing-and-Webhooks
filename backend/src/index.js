import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { initSchema, query } from './db.js';
import { getHealth } from './controllers/health.js';
import { authenticate } from './middleware/auth.js';
import { createOrder, getOrder, getOrderPublic } from './controllers/orders.js';
import { createPayment, getPayment, createPaymentPublic, getPaymentPublic, capturePayment } from './controllers/payments.js';
import { createRefund, getRefund } from './controllers/refunds.js';
import { listWebhookLogs, retryWebhook, getWebhookConfig, updateWebhookConfig, sendTestWebhook } from './controllers/webhooks.js';
import { getQueueStats } from './queues.js';
import { isoNow } from './utils.js';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const PORT = parseInt(process.env.PORT || '8000', 10);

async function seedMerchant() {
  const id = '550e8400-e29b-41d4-a716-446655440000';
  const email = process.env.TEST_MERCHANT_EMAIL || 'test@example.com';
  const apiKey = process.env.TEST_API_KEY || 'key_test_abc123';
  const apiSecret = process.env.TEST_API_SECRET || 'secret_test_xyz789';
  const name = 'Test Merchant';
  const webhookUrl = process.env.TEST_WEBHOOK_URL || null;

  const r = await query('SELECT id FROM merchants WHERE email=$1', [email]).catch(() => ({ rowCount: 0 }));
  if (r && r.rowCount > 0) {
    if (webhookUrl) {
      await query('UPDATE merchants SET webhook_url=$2 WHERE email=$1', [email, webhookUrl]).catch(()=>{});
    }
    return;
  }
  const now = isoNow();
  await query(
    `INSERT INTO merchants (id, name, email, api_key, api_secret, webhook_url, is_active, created_at, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,TRUE,$7,$7) ON CONFLICT (email) DO NOTHING`,
    [id, name, email, apiKey, apiSecret, webhookUrl, now]
  ).catch(() => {});
}

// Health
app.get('/health', getHealth);

// Test merchant endpoint (no auth)
app.get('/api/v1/test/merchant', async (req, res) => {
  try {
    const email = process.env.TEST_MERCHANT_EMAIL || 'test@example.com';
    const r = await query('SELECT id, email, api_key FROM merchants WHERE email=$1', [email]);
    if (r.rowCount === 0) return res.status(404).json({ seeded: false });
    const m = r.rows[0];
    res.status(200).json({ id: m.id, email: m.email, api_key: m.api_key, seeded: true });
  } catch {
    res.status(404).json({ seeded: false });
  }
});

// Public endpoints for checkout
app.get('/api/v1/orders/:order_id/public', getOrderPublic);
app.post('/api/v1/payments/public', createPaymentPublic);
app.get('/api/v1/payments/:payment_id/public', getPaymentPublic);

// Authenticated endpoints
app.post('/api/v1/orders', authenticate, createOrder);
app.get('/api/v1/orders/:order_id', authenticate, getOrder);
app.post('/api/v1/payments', authenticate, createPayment);
app.get('/api/v1/payments/:payment_id', authenticate, getPayment);
app.post('/api/v1/payments/:payment_id/capture', authenticate, capturePayment);
app.post('/api/v1/payments/:payment_id/refunds', authenticate, createRefund);
app.get('/api/v1/refunds/:refund_id', authenticate, getRefund);
app.get('/api/v1/webhooks', authenticate, listWebhookLogs);
app.post('/api/v1/webhooks/:webhook_id/retry', authenticate, retryWebhook);
app.get('/api/v1/merchant/webhook', authenticate, getWebhookConfig);
app.put('/api/v1/merchant/webhook', authenticate, updateWebhookConfig);
app.post('/api/v1/merchant/webhook/test', authenticate, sendTestWebhook);

// Optional: stats for dashboard
app.get('/api/v1/stats', authenticate, async (req, res) => {
  const merchantId = req.merchant.id;
  const totalPayments = await query('SELECT COUNT(*) FROM payments WHERE merchant_id=$1', [merchantId]);
  const successPayments = await query("SELECT COALESCE(SUM(amount),0) AS sum, COUNT(*) AS cnt FROM payments WHERE merchant_id=$1 AND status='success'", [merchantId]);
  const totalCount = parseInt(totalPayments.rows[0].count || '0', 10);
  const successCount = parseInt(successPayments.rows[0].cnt || '0', 10);
  const totalAmount = parseInt(successPayments.rows[0].sum || '0', 10);
  const successRate = totalCount === 0 ? 0 : Math.round((successCount / totalCount) * 100);
  res.status(200).json({ total_transactions: totalCount, total_amount: totalAmount, success_rate: successRate });
});

// List payments for merchant (for dashboard transactions)
app.get('/api/v1/payments', authenticate, async (req, res) => {
  const merchantId = req.merchant.id;
  const r = await query('SELECT id, order_id, amount, method, status, created_at FROM payments WHERE merchant_id=$1 ORDER BY created_at DESC LIMIT 100', [merchantId]);
  res.status(200).json(r.rows);
});

async function start() {
  try {
    await initSchema();
    await seedMerchant();
  } catch (e) {
    console.error('DB init failed; proceeding. Error:', e.message);
  }
  app.listen(PORT, () => console.log(`API listening on ${PORT}`));
}

start();

// Test jobs status endpoint (no auth)
app.get('/api/v1/test/jobs/status', async (req, res) => {
  try {
    const stats = await getQueueStats();
    const pending = (stats.payments.waiting || 0) + (stats.webhooks.waiting || 0) + (stats.refunds.waiting || 0);
    const processing = (stats.payments.active || 0) + (stats.webhooks.active || 0) + (stats.refunds.active || 0);
    const completed = (stats.payments.completed || 0) + (stats.webhooks.completed || 0) + (stats.refunds.completed || 0);
    const failed = (stats.payments.failed || 0) + (stats.webhooks.failed || 0) + (stats.refunds.failed || 0);
    const worker_status = 'running';
    res.status(200).json({ pending, processing, completed, failed, worker_status });
  } catch {
    res.status(200).json({ pending: 0, processing: 0, completed: 0, failed: 0, worker_status: 'stopped' });
  }
});
