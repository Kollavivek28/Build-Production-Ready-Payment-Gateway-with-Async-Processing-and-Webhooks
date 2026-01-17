# Payment Gateway

Services:
- API: Node/Express on `8000`
- Dashboard: React (Vite) served via Nginx on `3000`
- Checkout: React (Vite) served via Nginx on `3001`
- Postgres: `5432`

## Quick Start (Docker Compose)

1. Ensure Docker is installed and running.
2. From the project root, run:

```powershell
docker compose up --build
```

This will start Postgres, seed the test merchant, then start the API, dashboard, and checkout.

## Environment

See `.env.example` for required variables. Docker Compose sets these for the API.

## API Endpoints

- `GET /health` — returns `{ status, database, timestamp }`
- `GET /api/v1/test/merchant` — returns seeded merchant (`id`, `email`, `api_key`, `seeded`)
- `POST /api/v1/orders` — authenticated; create order
- `GET /api/v1/orders/:order_id` — authenticated; fetch order
- `POST /api/v1/payments` — authenticated; create payment (processing → success/failed)
- `GET /api/v1/payments/:payment_id` — authenticated; fetch payment
- `GET /api/v1/stats` — authenticated; merchant stats
- Public (checkout):
  - `GET /api/v1/orders/:order_id/public`
  - `POST /api/v1/payments/public`
  - `GET /api/v1/payments/:payment_id/public`

Auth headers:
- `X-Api-Key: key_test_abc123`
- `X-Api-Secret: secret_test_xyz789`

## Frontend

- Dashboard: visit `http://localhost:3000/login` and log in with `test@example.com` (any password). Dashboard shows API credentials and stats. Transactions view lists recent payments.
- Checkout: visit `http://localhost:3001/checkout?order_id=<order_id>` to pay for an order. Uses public endpoints, shows processing, and redirects to success/failure based on status.

## Notes

- IDs: Orders follow `order_` + 16 alphanumerics; Payments follow `pay_` + 16 alphanumerics.
- Payments are created directly with `processing` status and then updated to `success` or `failed` after simulated delay.
- Test mode: configure deterministic processing via `TEST_MODE`, `TEST_PAYMENT_SUCCESS`, and `TEST_PROCESSING_DELAY`.
