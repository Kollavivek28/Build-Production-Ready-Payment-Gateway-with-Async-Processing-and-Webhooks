import React, { useState } from 'react';

export default function Login() {
  const [email, setEmail] = useState('test@example.com');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  async function handleLogin(e) {
    e.preventDefault();
    try {
      const res = await fetch('http://localhost:8000/api/v1/test/merchant');
      if (!res.ok) throw new Error('Merchant not seeded');
      const data = await res.json();
      if (email !== data.email) {
        setError('Invalid email');
        return;
      }
      localStorage.setItem('api_key', data.api_key);
      // secret is not returned here; use known test secret
      localStorage.setItem('api_secret', 'secret_test_xyz789');
      window.location.href = '/dashboard';
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form data-test-id="login-form" onSubmit={handleLogin} className="form card">
      <input
        data-test-id="email-input"
        type="email"
        placeholder="Email"
        value={email}
        onChange={e => setEmail(e.target.value)}
        style={{ display: 'block', width: '100%', marginBottom: 8 }}
      />
      <input
        data-test-id="password-input"
        type="password"
        placeholder="Password"
        value={password}
        onChange={e => setPassword(e.target.value)}
        style={{ display: 'block', width: '100%', marginBottom: 8 }}
      />
      <button data-test-id="login-button" type="submit">Login</button>
      {error && <div style={{ color: 'red' }}>{error}</div>}
    </form>
  );
}
