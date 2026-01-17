import { createModal } from './modal.js';

class PaymentGateway {
  constructor(options = {}) {
    const { key, orderId, onSuccess, onFailure, onClose } = options;
    if (!key) throw new Error('key is required');
    if (!orderId) throw new Error('orderId is required');
    this.key = key;
    this.orderId = orderId;
    this.onSuccess = typeof onSuccess === 'function' ? onSuccess : () => {};
    this.onFailure = typeof onFailure === 'function' ? onFailure : () => {};
    this.onClose = typeof onClose === 'function' ? onClose : () => {};
    this.modal = null;
    this._handleMessage = this._handleMessage.bind(this);
  }

  open() {
    const iframeSrc = `http://localhost:3001/checkout?order_id=${encodeURIComponent(this.orderId)}&embedded=true`;
    this.modal = createModal(iframeSrc);
    window.addEventListener('message', this._handleMessage);
    document.body.appendChild(this.modal);
    this.modal.style.display = 'block';
  }

  close() {
    if (this.modal && this.modal.parentNode) {
      this.modal.parentNode.removeChild(this.modal);
      this.modal = null;
    }
    window.removeEventListener('message', this._handleMessage);
    try { this.onClose(); } catch {}
  }

  _handleMessage(event) {
    const msg = event.data || {};
    if (msg.type === 'payment_success') {
      try { this.onSuccess(msg.data); } catch {}
      this.close();
    } else if (msg.type === 'payment_failed') {
      try { this.onFailure(msg.data); } catch {}
    } else if (msg.type === 'close_modal') {
      this.close();
    }
  }
}

window.PaymentGateway = PaymentGateway;
export default PaymentGateway;
