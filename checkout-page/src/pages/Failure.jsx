import React from 'react';

export default function Failure() {
  return (
    <div className="container card">
      <h2>Payment Failed</h2>
      <span data-test-id="error-message">Payment could not be processed</span>
      <button data-test-id="retry-button" onClick={()=>{ window.history.back(); }}>Try Again</button>
    </div>
  );
}
