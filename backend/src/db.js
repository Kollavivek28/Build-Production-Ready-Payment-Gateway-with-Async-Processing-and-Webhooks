import pg from 'pg';
const { Pool } = pg;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

export async function query(sql, params) {
  const res = await pool.query(sql, params);
  return res;
}

export async function checkConnection() {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

export async function initSchema() {
  const fs = await import('fs');
  const path = await import('path');
  const schemaPath = path.join(process.cwd(), 'src', 'resources', 'schema.sql');
  const ddl = fs.readFileSync(schemaPath, 'utf-8');
  await pool.query(ddl);
}

export default pool;
