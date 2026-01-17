import { query } from '../db.js';
import { isoNow, processingConfig } from '../utils.js';
import { enqueueDeliverWebhook } from '../queues.js';

export async function processPaymentJob({ paymentId, method }) {
  // Fetch payment
  const r = await query('SELECT * FROM payments WHERE id=$1', [paymentId]);
  if (r.rowCount === 0) return;
  const payment = r.rows[0];

  // Simulate processing delay
  const cfg = processingConfig(method || payment.method);
  await new Promise(resolve => setTimeout(resolve, cfg.delay));

  const now = isoNow();
  let status = 'failed';
  let errorCode = 'PAYMENT_FAILED';
  let errorDescription = 'Payment processing failed';
  if (cfg.success) {
    status = 'success';
    errorCode = null;
    errorDescription = null;
  }
  await query('UPDATE payments SET status=$2, error_code=$3, error_description=$4, updated_at=$5 WHERE id=$1', [paymentId, status, errorCode, errorDescription, now]);

  // Enqueue webhook
  const event = status === 'success' ? 'payment.success' : 'payment.failed';
  const payload = {
    event,
    timestamp: Math.floor(Date.now() / 1000),
    data: {
      payment: {
        id: payment.id,
        order_id: payment.order_id,
        amount: payment.amount,
        currency: payment.currency,
        method: payment.method,
        vpa: payment.vpa,
        status,
        created_at: payment.created_at
      }
    }
  };
  await enqueueDeliverWebhook(payment.merchant_id, event, payload);
}
