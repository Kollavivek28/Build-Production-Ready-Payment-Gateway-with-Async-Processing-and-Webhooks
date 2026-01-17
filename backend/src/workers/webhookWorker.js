import axios from 'axios';
import { query } from '../db.js';
import { isoNow, signWebhookPayload, getWebhookRetrySchedule } from '../utils.js';
import { v4 as uuidv4 } from 'uuid';

export async function deliverWebhookJob({ merchantId, event, payload }) {
  // Get merchant config
  const mr = await query('SELECT id, webhook_url, webhook_secret FROM merchants WHERE id=$1', [merchantId]);
  if (mr.rowCount === 0) return;
  const merchant = mr.rows[0];
  if (!merchant.webhook_url) return; // skip if not configured

  // Prepare log record
  const payloadStr = JSON.stringify(payload);
  const signature = signWebhookPayload(payloadStr, merchant.webhook_secret || '');

  // Create or fetch existing pending log (for retries)
  let log;
  const existing = await query(
    `SELECT * FROM webhook_logs WHERE merchant_id=$1 AND event=$2 AND status='pending' ORDER BY created_at DESC LIMIT 1`,
    [merchantId, event]
  );
  if (existing.rowCount > 0) {
    log = existing.rows[0];
  } else {
    const id = uuidv4();
    const lr = await query(
      `INSERT INTO webhook_logs (id, merchant_id, event, payload, status, attempts, created_at)
       VALUES ($1,$2,$3,$4,'pending',0,$5) RETURNING *`,
      [id, merchantId, event, payload, isoNow()]
    );
    log = lr.rows[0];
  }

  const attemptNo = (log.attempts || 0) + 1;
  let responseCode = null;
  let responseBody = null;
  let success = false;
  try {
    const resp = await axios.post(merchant.webhook_url, payload, {
      timeout: 5000,
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Signature': signature
      }
    });
    responseCode = resp.status;
    responseBody = typeof resp.data === 'string' ? resp.data : JSON.stringify(resp.data);
    success = resp.status >= 200 && resp.status < 300;
  } catch (e) {
    responseCode = e.response?.status || 0;
    responseBody = e.response?.data ? (typeof e.response.data === 'string' ? e.response.data : JSON.stringify(e.response.data)) : (e.message || '');
  }

  const now = isoNow();
  if (success) {
    await query(
      `UPDATE webhook_logs SET status='success', attempts=$2, last_attempt_at=$3, response_code=$4, response_body=$5 WHERE id=$1`,
      [log.id, attemptNo, now, responseCode, responseBody]
    );
  } else {
    const schedule = getWebhookRetrySchedule();
    const idx = Math.min(attemptNo - 1, schedule.length - 1);
    const nextMs = schedule[idx] * 1000;
    const nextRetryAt = new Date(Date.now() + nextMs).toISOString();
    const status = attemptNo >= 5 ? 'failed' : 'pending';
    await query(
      `UPDATE webhook_logs SET status=$2, attempts=$3, last_attempt_at=$4, next_retry_at=$5, response_code=$6, response_body=$7 WHERE id=$1`,
      [log.id, status, attemptNo, now, nextRetryAt, responseCode, responseBody]
    );
    // If still pending, re-enqueue job for future attempt
    if (status === 'pending') {
      // Re-enqueue via delay
      const { webhooksQueue } = await import('../queues.js');
      await webhooksQueue.add('DeliverWebhookJob', { merchantId, event, payload }, { delay: nextMs, removeOnComplete: true, removeOnFail: false });
    }
  }
}
