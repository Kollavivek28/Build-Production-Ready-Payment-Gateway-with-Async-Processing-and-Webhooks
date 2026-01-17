import React from 'react';

export default function Success() {
  const params = new URLSearchParams(window.location.search);
  const pid = params.get('payment_id');
  return (
    <div className="container card">
      <h2>Payment Successful!</h2>
      <div>
        <span>Payment ID: </span>
        <span data-test-id="payment-id">{pid}</span>
      </div>
      <span data-test-id="success-message">Your payment has been processed successfully</span>
    </div>
  );
}
