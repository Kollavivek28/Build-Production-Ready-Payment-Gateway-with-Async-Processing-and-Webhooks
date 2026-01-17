import { checkConnection } from '../db.js';
import { isoNow } from '../utils.js';

export async function getHealth(req, res) {
  const dbOK = await checkConnection();
  res.status(200).json({
    status: 'healthy',
    database: dbOK ? 'connected' : 'disconnected',
    timestamp: isoNow()
  });
}
