import crypto from 'crypto';
export function isoNow() {
  return new Date().toISOString();
}

function randomString(length) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < length; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export async function generateId(prefix, table) {
  // prefix: 'order_' or 'pay_'; table: 'orders' or 'payments'
  while (true) {
    const id = `${prefix}${randomString(16)}`;
    const { query } = await import('./db.js');
    const res = await query(`SELECT 1 FROM ${table} WHERE id=$1`, [id]);
    if (res.rowCount === 0) return id;
  }
}

export function errorResponse(code, description) {
  return { error: { code, description } };
}

export function validateVPA(vpa) {
  const re = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9]+$/;
  return re.test(vpa || '');
}

export function cleanCardNumber(num) {
  return (num || '').replace(/[^0-9]/g, '');
}

export function luhnValid(num) {
  const s = cleanCardNumber(num);
  if (!/^[0-9]{13,19}$/.test(s)) return false;
  let sum = 0;
  let dbl = false;
  for (let i = s.length - 1; i >= 0; i--) {
    let d = parseInt(s[i], 10);
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

export function detectNetwork(num) {
  const s = cleanCardNumber(num);
  if (s.startsWith('4')) return 'visa';
  const two = s.slice(0, 2);
  if (['51','52','53','54','55'].includes(two)) return 'mastercard';
  if (['34','37'].includes(two)) return 'amex';
  const twoNum = parseInt(two, 10);
  if (two.startsWith('60') || two.startsWith('65')) return 'rupay';
  if (!Number.isNaN(twoNum) && twoNum >= 81 && twoNum <= 89) return 'rupay';
  return 'unknown';
}

export function expiryValid(monthStr, yearStr) {
  const m = parseInt(monthStr, 10);
  if (!(m >= 1 && m <= 12)) return false;
  let y = parseInt(yearStr, 10);
  if (yearStr && yearStr.length === 2) y = 2000 + y;
  if (!(y >= 2000 && y <= 2100)) return false;
  const now = new Date();
  const curY = now.getUTCFullYear();
  const curM = now.getUTCMonth() + 1;
  return y > curY || (y === curY && m >= curM);
}

export function processingConfig(method) {
  const testMode = (process.env.TEST_MODE || 'false').toLowerCase() === 'true';
  if (testMode) {
    const delay = parseInt(process.env.TEST_PROCESSING_DELAY || '1000', 10);
    const success = (process.env.TEST_PAYMENT_SUCCESS || 'true').toLowerCase() === 'true';
    return { delay, success };
  }
  const min = parseInt(process.env.PROCESSING_DELAY_MIN || '5000', 10);
  const max = parseInt(process.env.PROCESSING_DELAY_MAX || '10000', 10);
  const delay = Math.floor(Math.random() * (max - min + 1)) + min;
  let rate = 0.9;
  if (method === 'card') rate = parseFloat(process.env.CARD_SUCCESS_RATE || '0.95');
  if (method === 'upi') rate = parseFloat(process.env.UPI_SUCCESS_RATE || '0.90');
  const success = Math.random() < rate;
  return { delay, success };
}

export function signWebhookPayload(payloadJsonString, secret) {
  return crypto.createHmac('sha256', secret || '').update(payloadJsonString).digest('hex');
}

export function getWebhookRetrySchedule() {
  const test = (process.env.WEBHOOK_RETRY_INTERVALS_TEST || 'false').toLowerCase() === 'true';
  if (test) return [0, 5, 10, 15, 20];
  return [0, 60, 300, 1800, 7200];
}
