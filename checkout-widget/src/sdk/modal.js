export function createModal(iframeSrc) {
  const modal = document.createElement('div');
  modal.id = 'payment-gateway-modal';
  modal.setAttribute('data-test-id', 'payment-modal');
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  const content = document.createElement('div');
  content.className = 'modal-content';
  const iframe = document.createElement('iframe');
  iframe.setAttribute('data-test-id', 'payment-iframe');
  iframe.src = iframeSrc;
  iframe.style.width = '400px';
  iframe.style.height = '600px';
  iframe.style.border = 'none';
  const closeBtn = document.createElement('button');
  closeBtn.setAttribute('data-test-id', 'close-modal-button');
  closeBtn.className = 'close-button';
  closeBtn.textContent = '×';
  closeBtn.onclick = () => {
    window.postMessage({ type: 'close_modal' }, '*');
  };
  content.appendChild(iframe);
  content.appendChild(closeBtn);
  overlay.appendChild(content);
  modal.appendChild(overlay);
  return modal;
}
