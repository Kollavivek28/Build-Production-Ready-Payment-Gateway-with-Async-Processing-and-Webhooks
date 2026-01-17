export default function CheckoutForm() {
  function sendMessage(type, data) {
    window.parent.postMessage({ type, data }, '*');
  }
  return (
    `<div data-test-id="embedded-checkout">
      <h3>Embedded Checkout</h3>
      <button data-test-id="simulate-success" onclick="parent.postMessage({type:'payment_success', data:{ paymentId: 'pay_test' }}, '*')">Simulate Success</button>
      <button data-test-id="simulate-failure" onclick="parent.postMessage({type:'payment_failed', data:{ error: 'failed' }}, '*')">Simulate Failure</button>
    </div>`
  );
}
