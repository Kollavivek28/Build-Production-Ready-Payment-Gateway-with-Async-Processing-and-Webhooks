import React, { useEffect, useState } from 'react';

export default function Checkout() {
  const params = new URLSearchParams(window.location.search);
  const orderId = params.get('order_id');
  const embedded = params.get('embedded') === 'true';
  const [order, setOrder] = useState(null);
  const [method, setMethod] = useState('');
  const [vpa, setVpa] = useState('');
  const [card, setCard] = useState({ number: '', expiry: '', cvv: '', holder_name: '' });
  const [processing, setProcessing] = useState(false);
  const [paymentId, setPaymentId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadOrder() {
      if (!orderId) return;
      const res = await fetch(`http://localhost:8000/api/v1/orders/${orderId}/public`);
      if (res.ok) setOrder(await res.json());
    }
    loadOrder();
  }, [orderId]);

  function showUPIForm() { setMethod('upi'); }
  function showCardForm() { setMethod('card'); }

  async function submitUPI(e) {
    e.preventDefault();
    setProcessing(true);
    setError('');
    try {
      const res = await fetch('http://localhost:8000/api/v1/payments/public', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: orderId, method: 'upi', vpa })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.description || 'Payment error');
      setPaymentId(data.id);
      await pollPayment(data.id);
    } catch (err) {
      setError(err.message);
      setProcessing(false);
    }
  }

  async function submitCard(e) {
    e.preventDefault();
    setProcessing(true);
    setError('');
    try {
      const [mm, yy] = (card.expiry || '').split('/');
      const res = await fetch('http://localhost:8000/api/v1/payments/public', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: orderId, method: 'card', card: { number: card.number, expiry_month: mm, expiry_year: yy, cvv: card.cvv, holder_name: card.holder_name } })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.description || 'Payment error');
      setPaymentId(data.id);
      await pollPayment(data.id);
    } catch (err) {
      setError(err.message);
      setProcessing(false);
    }
  }

  async function pollPayment(id) {
    const interval = setInterval(async () => {
      const res = await fetch(`http://localhost:8000/api/v1/payments/${id}/public`);
      if (!res.ok) return;
      const p = await res.json();
      if (p.status === 'success') {
        clearInterval(interval);
        if (embedded) {
          window.parent.postMessage({ type: 'payment_success', data: { paymentId: id } }, '*');
        } else {
          window.location.href = `/success?payment_id=${id}`;
        }
      }
      if (p.status === 'failed') {
        clearInterval(interval);
        if (embedded) {
          window.parent.postMessage({ type: 'payment_failed', data: { paymentId: id } }, '*');
        } else {
          window.location.href = `/failure?payment_id=${id}`;
        }
      }
    }, 2000);
  }

  const fmtAmount = (p) => `₹${((p||0)/100).toFixed(2)}`;

  return (
    <div data-test-id="checkout-container" className="container card">
      <div data-test-id="order-summary" className="stack">
        <h2>Complete Payment</h2>
        <div>
          <span>Amount: </span>
          <span data-test-id="order-amount">{fmtAmount(order?.amount)}</span>
        </div>
        <div>
          <span>Order ID: </span>
          <span data-test-id="order-id">{orderId}</span>
        </div>
      </div>

      <div data-test-id="payment-methods" className="row">
        <button data-test-id="method-upi" data-method="upi" onClick={showUPIForm}>UPI</button>
        <button data-test-id="method-card" data-method="card" onClick={showCardForm} style={{ marginLeft: 8 }}>Card</button>
      </div>

      <form data-test-id="upi-form" style={{ display: method==='upi' ? 'block' : 'none' }} className="stack" onSubmit={submitUPI}>
        <input data-test-id="vpa-input" placeholder="username@bank" type="text" value={vpa} onChange={e=>setVpa(e.target.value)} />
        <button data-test-id="pay-button" type="submit">Pay {fmtAmount(order?.amount)}</button>
      </form>

      <form data-test-id="card-form" style={{ display: method==='card' ? 'block' : 'none' }} className="stack" onSubmit={submitCard}>
        <input data-test-id="card-number-input" placeholder="Card Number" type="text" value={card.number} onChange={e=>setCard({...card, number: e.target.value})} />
        <input data-test-id="expiry-input" placeholder="MM/YY" type="text" value={card.expiry} onChange={e=>setCard({...card, expiry: e.target.value})} />
        <input data-test-id="cvv-input" placeholder="CVV" type="text" value={card.cvv} onChange={e=>setCard({...card, cvv: e.target.value})} />
        <input data-test-id="cardholder-name-input" placeholder="Name on Card" type="text" value={card.holder_name} onChange={e=>setCard({...card, holder_name: e.target.value})} />
        <button data-test-id="pay-button" type="submit">Pay {fmtAmount(order?.amount)}</button>
      </form>

      <div data-test-id="processing-state" style={{ display: processing ? 'block' : 'none' }} className="row">
        <div className="spinner"></div>
        <span data-test-id="processing-message">Processing payment...</span>
      </div>

      <div data-test-id="success-state" style={{ display: 'none' }}>
        <h2>Payment Successful!</h2>
        <div>
          <span>Payment ID: </span>
          <span data-test-id="payment-id">{paymentId}</span>
        </div>
        <span data-test-id="success-message">Your payment has been processed successfully</span>
      </div>

      <div data-test-id="error-state" style={{ display: error ? 'block' : 'none' }} className="card" >
        <h2>Payment Failed</h2>
        <span data-test-id="error-message">{error || 'Payment could not be processed'}</span>
        <button data-test-id="retry-button" onClick={()=>{ setError(''); setProcessing(false); }}>Try Again</button>
      </div>
    </div>
  );
}
