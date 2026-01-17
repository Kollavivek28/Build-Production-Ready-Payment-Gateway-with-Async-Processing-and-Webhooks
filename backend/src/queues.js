import { Queue, QueueEvents } from 'bullmq';
import IORedis from 'ioredis';

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });

export const paymentsQueue = new Queue('payments', { connection });
export const webhooksQueue = new Queue('webhooks', { connection });
export const refundsQueue = new Queue('refunds', { connection });

export const paymentsEvents = new QueueEvents('payments', { connection });
export const webhooksEvents = new QueueEvents('webhooks', { connection });
export const refundsEvents = new QueueEvents('refunds', { connection });

export async function enqueueProcessPayment(paymentId, method) {
  await paymentsQueue.add('ProcessPaymentJob', { paymentId, method }, { attempts: 1, removeOnComplete: true, removeOnFail: false });
}

export async function enqueueDeliverWebhook(merchantId, event, payload) {
  await webhooksQueue.add('DeliverWebhookJob', { merchantId, event, payload }, { attempts: 1, removeOnComplete: true, removeOnFail: false });
}

export async function enqueueProcessRefund(refundId) {
  await refundsQueue.add('ProcessRefundJob', { refundId }, { attempts: 1, removeOnComplete: true, removeOnFail: false });
}

export async function getQueueStats() {
  const paymentsCounts = await paymentsQueue.getJobCounts();
  const webhooksCounts = await webhooksQueue.getJobCounts();
  const refundsCounts = await refundsQueue.getJobCounts();
  return { payments: paymentsCounts, webhooks: webhooksCounts, refunds: refundsCounts };
}

export default connection;
