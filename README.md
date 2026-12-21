# Eshan Clicks — Photography Contest Starter

A small Node.js + Express + SQLite starter with photo uploads, a ₹5 Razorpay checkout, signature verification, and a password-protected admin listing.

## Run locally

1. Install Node.js 18+.
2. Copy `.env.example` to `.env`.
3. Add your Razorpay **test** Key ID and Key Secret from the Razorpay dashboard.
4. Set a long unique `ADMIN_PASSWORD`.
5. Run:

```bash
npm install
npm start
```

Open http://localhost:3000

## Razorpay setup

- Start with Razorpay Test Mode credentials.
- The server creates a ₹5 (500 paise) order.
- Checkout returns a signature which the server verifies using the secret.
- Never put `RAZORPAY_KEY_SECRET` in browser code or share it publicly.
- Switch to live keys only after your Razorpay account is activated and the full flow has been tested.

## Before public launch

This is a starter, not a fully hardened production deployment. Before accepting real payments:
- Deploy behind HTTPS on a trusted Node hosting provider.
- Set `PUBLIC_BASE_URL` to your real domain.
- Add Razorpay webhooks and reconcile payment status server-side; do not rely only on the browser callback.
- Add rate limiting, CSRF/origin protections, stronger admin authentication, backups, moderation, and privacy/contest terms.
- Use durable object storage for photos; local `uploads/` may be ephemeral on many hosting platforms.
- Add contest deadline, rules, prize details, refund policy, and contact information.
- Review Razorpay's current account, KYC and transaction requirements.

The current admin dashboard is a simple password-header demo. Use a proper login/session system before production.
