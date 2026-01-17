import React, { useEffect, useState } from 'react';

export default function Dashboard() {
  const [merchant, setMerchant] = useState(null);
  const [stats, setStats] = useState({ total_transactions: 0, total_amount: 0, success_rate: 0 });

  useEffect(() => {
    async function fetchMerchant() {
      const res = await fetch('http://localhost:8000/api/v1/test/merchant');
      if (res.ok) setMerchant(await res.json());
    }
    async function fetchStats() {
      const apiKey = localStorage.getItem('api_key');
      const apiSecret = localStorage.getItem('api_secret');
      const res = await fetch('http://localhost:8000/api/v1/stats', {
        headers: { 'X-Api-Key': apiKey || '', 'X-Api-Secret': apiSecret || '' }
      });
      if (res.ok) setStats(await res.json());
    }
    fetchMerchant();
    fetchStats();
  }, []);

  const fmtCurrency = (paisa) => {
    const rupees = (paisa || 0) / 100;
    return `₹${rupees.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  return (
    <div data-test-id="dashboard" className="container">
      <div data-test-id="api-credentials" className="card" style={{ marginBottom: 20 }}>
        <div>
          <label>API Key</label>
          <span data-test-id="api-key">{merchant?.api_key || 'key_test_abc123'}</span>
        </div>
        <div>
          <label>API Secret</label>
          <span data-test-id="api-secret">{'secret_test_xyz789'}</span>
        </div>
      </div>

      <div data-test-id="stats-container" className="stats card">
        <div data-test-id="total-transactions">{stats.total_transactions}</div>
        <div data-test-id="total-amount">{fmtCurrency(stats.total_amount)}</div>
        <div data-test-id="success-rate">{stats.success_rate}%</div>
      </div>
      <div style={{ marginTop: 20 }}>
        <a href="/dashboard/transactions">View Transactions</a>
      </div>
    </div>
  );
}
