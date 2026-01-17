import { query } from '../db.js';
import { isoNow } from '../utils.js';
import { enqueueDeliverWebhook } from '../queues.js';

export async function processRefundJob({ refundId }) {
  // Fetch refund
  const rr = await query('SELECT * FROM refunds WHERE id=$1', [refundId]);
  if (rr.rowCount === 0) return;
  const refund = rr.rows[0];

  // Fetch payment
  const pr = await query('SELECT * FROM payments WHERE id=$1', [refund.payment_id]);
  if (pr.rowCount === 0) return;
  const payment = pr.rows[0];

  // Ensure refundable state
  if (payment.status !== 'success') {
    return; // nothing to do
  }

  // Simulate delay (3-5 seconds, use test mode if set)
  const testMode = (process.env.TEST_MODE || 'false').toLowerCase() === 'true';
  let delayMs = testMode ? parseInt(process.env.TEST_REFUND_DELAY || '1000', 10) : (Math.floor(Math.random() * (5000 - 3000 + 1)) + 3000);
  await new Promise(resolve => setTimeout(resolve, delayMs));

  const now = isoNow();
  await query("UPDATE refunds SET status='processed', processed_at=$2 WHERE id=$1", [refundId, now]);

  // Optional: mark payment fully refunded when amounts match - skipping change to payment for simplicity

  // Enqueue webhook
  const payload = {
    event: 'refund.processed',
    timestamp: Math.floor(Date.now() / 1000),
    data: {
      refund: {
        id: refund.id,
        payment_id: refund.payment_id,
        amount: refund.amount,
        reason: refund.reason,
        status: 'processed',
        created_at: refund.created_at,
        processed_at: now
      }
    }
  };
  await enqueueDeliverWebhook(refund.merchant_id, 'refund.processed', payload);
}
