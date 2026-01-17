import React, { useEffect, useState } from 'react';

export default function Transactions() {
  const [rows, setRows] = useState([]);

  useEffect(() => {
    async function fetchPayments() {
      const apiKey = localStorage.getItem('api_key');
      const apiSecret = localStorage.getItem('api_secret');
      const res = await fetch('http://localhost:8000/api/v1/payments', {
        headers: { 'X-Api-Key': apiKey || '', 'X-Api-Secret': apiSecret || '' }
      });
      if (res.ok) setRows(await res.json());
    }
    fetchPayments();
  }, []);

  return (
    <div className="container table-wrap">
    <table data-test-id="transactions-table">
      <thead>
        <tr>
          <th>Payment ID</th>
          <th>Order ID</th>
          <th>Amount</th>
          <th>Method</th>
          <th>Status</th>
          <th>Created</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(r => (
          <tr key={r.id} data-test-id="transaction-row" data-payment-id={r.id}>
            <td data-test-id="payment-id">{r.id}</td>
            <td data-test-id="order-id">{r.order_id}</td>
            <td data-test-id="amount">{r.amount}</td>
            <td data-test-id="method">{r.method}</td>
            <td data-test-id="status">{r.status}</td>
            <td data-test-id="created-at">{new Date(r.created_at).toLocaleString()}</td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}
