import { query } from '../db.js';
import { errorResponse } from '../utils.js';

export async function authenticate(req, res, next) {
  const key = req.header('X-Api-Key');
  const secret = req.header('X-Api-Secret');
  if (!key || !secret) {
    return res.status(401).json(errorResponse('AUTHENTICATION_ERROR', 'Invalid API credentials'));
  }
  const result = await query('SELECT * FROM merchants WHERE api_key=$1 AND api_secret=$2 AND is_active=TRUE', [key, secret]);
  if (result.rowCount === 0) {
    return res.status(401).json(errorResponse('AUTHENTICATION_ERROR', 'Invalid API credentials'));
  }
  req.merchant = result.rows[0];
  next();
}
