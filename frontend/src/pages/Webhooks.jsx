import React, { useEffect, useState } from 'react';

export default function Webhooks() {
  const [logs, setLogs] = useState([]);
  const [url, setUrl] = useState('');
  const [secret, setSecret] = useState('');

  async function loadLogs() {
    const key = localStorage.getItem('api_key');
    const secretKey = localStorage.getItem('api_secret');
    const res = await fetch('http://localhost:8000/api/v1/webhooks?limit=10&offset=0', {
      headers: { 'X-Api-Key': key || '', 'X-Api-Secret': secretKey || '' }
    });
    if (res.ok) {
      const data = await res.json();
      setLogs(data.data || []);
    }
  }

  useEffect(() => {
    loadLogs();
    (async () => {
      const key = localStorage.getItem('api_key');
      const secretKey = localStorage.getItem('api_secret');
      const r = await fetch('http://localhost:8000/api/v1/merchant/webhook', { headers: { 'X-Api-Key': key || '', 'X-Api-Secret': secretKey || '' }});
      if (r.ok) {
        const data = await r.json();
        setUrl(data.webhook_url || '');
        setSecret(data.webhook_secret || '');
      }
    })();
  }, []);

  async function retry(id) {
    const key = localStorage.getItem('api_key');
    const secretKey = localStorage.getItem('api_secret');
    await fetch(`http://localhost:8000/api/v1/webhooks/${id}/retry`, {
      method: 'POST', headers: { 'X-Api-Key': key || '', 'X-Api-Secret': secretKey || '' }
    });
    loadLogs();
  }

  async function saveConfig(e) {
    e.preventDefault();
    const key = localStorage.getItem('api_key');
    const secretKey = localStorage.getItem('api_secret');
    const res = await fetch('http://localhost:8000/api/v1/merchant/webhook', {
      method: 'PUT', headers: { 'X-Api-Key': key || '', 'X-Api-Secret': secretKey || '', 'Content-Type': 'application/json' },
      body: JSON.stringify({ webhook_url: url })
    });
    if (res.ok) {
      const data = await res.json();
      setUrl(data.webhook_url || '');
      setSecret(data.webhook_secret || '');
      loadLogs();
    }
  }
  async function sendTest() {
    const key = localStorage.getItem('api_key');
    const secretKey = localStorage.getItem('api_secret');
    await fetch('http://localhost:8000/api/v1/merchant/webhook/test', { method: 'POST', headers: { 'X-Api-Key': key || '', 'X-Api-Secret': secretKey || '' }});
    loadLogs();
  }

  return (
    <div data-test-id="webhook-config">
      <h2>Webhook Configuration</h2>
      <form data-test-id="webhook-config-form" onSubmit={saveConfig}>
        <div>
          <label>Webhook URL</label>
          <input data-test-id="webhook-url-input" type="url" placeholder="https://yoursite.com/webhook" value={url} onChange={e=>setUrl(e.target.value)} />
        </div>
        <div>
          <label>Webhook Secret</label>
          <span data-test-id="webhook-secret">{secret}</span>
          <button data-test-id="regenerate-secret-button" type="button" onClick={async ()=>{
            const key = localStorage.getItem('api_key');
            const secretKey = localStorage.getItem('api_secret');
            const res = await fetch('http://localhost:8000/api/v1/merchant/webhook', {
              method: 'PUT', headers: { 'X-Api-Key': key || '', 'X-Api-Secret': secretKey || '', 'Content-Type': 'application/json' },
              body: JSON.stringify({ regenerate: true })
            });
            if (res.ok) {
              const data = await res.json();
              setSecret(data.webhook_secret || '');
            }
          }}>Regenerate</button>
        </div>
        <button data-test-id="save-webhook-button" type="submit">Save Configuration</button>
        <button data-test-id="test-webhook-button" type="button" onClick={sendTest}>Send Test Webhook</button>
      </form>

      <h3>Webhook Logs</h3>
      <table data-test-id="webhook-logs-table">
        <thead>
          <tr>
            <th>Event</th>
            <th>Status</th>
            <th>Attempts</th>
            <th>Last Attempt</th>
            <th>Response Code</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {logs.map(l => (
            <tr key={l.id} data-test-id="webhook-log-item" data-webhook-id={l.id}>
              <td data-test-id="webhook-event">{l.event}</td>
              <td data-test-id="webhook-status">{l.status}</td>
              <td data-test-id="webhook-attempts">{l.attempts}</td>
              <td data-test-id="webhook-last-attempt">{l.last_attempt_at || ''}</td>
              <td data-test-id="webhook-response-code">{l.response_code || ''}</td>
              <td>
                <button data-test-id="retry-webhook-button" data-webhook-id={l.id} onClick={()=>retry(l.id)}>Retry</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
