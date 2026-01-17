import dotenv from 'dotenv';
dotenv.config();

import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import { processPaymentJob } from './workers/paymentWorker.js';
import { deliverWebhookJob } from './workers/webhookWorker.js';
import { processRefundJob } from './workers/refundWorker.js';

const connection = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', { maxRetriesPerRequest: null });

const paymentWorker = new Worker('payments', async (job) => {
  if (job.name === 'ProcessPaymentJob') {
    return processPaymentJob(job.data);
  }
}, { connection });

const webhookWorker = new Worker('webhooks', async (job) => {
  if (job.name === 'DeliverWebhookJob') {
    return deliverWebhookJob(job.data);
  }
}, { connection });

const refundWorker = new Worker('refunds', async (job) => {
  if (job.name === 'ProcessRefundJob') {
    return processRefundJob(job.data);
  }
}, { connection });

function logStatus(name, worker) {
  worker.on('ready', () => console.log(`${name} ready`));
  worker.on('error', (err) => console.error(`${name} error:`, err.message));
  worker.on('completed', (job) => console.log(`${name} completed`, job.id));
  worker.on('failed', (job, err) => console.error(`${name} failed`, job?.id, err?.message));
}

logStatus('PaymentWorker', paymentWorker);
logStatus('WebhookWorker', webhookWorker);
logStatus('RefundWorker', refundWorker);

console.log('Workers started');
