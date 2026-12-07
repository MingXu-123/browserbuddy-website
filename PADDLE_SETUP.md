# Paddle live fulfillment setup

This branch adds a signed Paddle webhook handler and a private R2-backed, time-limited download flow. Checkout remains disabled until the dashboard resources and secrets below are configured and tested.

## Cloudflare setup

1. In Cloudflare, create an R2 bucket named `browserbuddy-fulfillment` (private; do not enable public access).
2. Upload the final, tested macOS installer to the bucket root with this exact object key: `BrowserBuddy-2.3.1.dmg`.
3. In the `browserbuddy-website` Worker, add this secret:
   - `PADDLE_NOTIFICATION_SECRET`: the endpoint secret key from Paddle > Developer tools > Notifications.
4. The Wrangler config binds the R2 bucket as `DOWNLOADS`. After the branch is merged and deployed, check:
   - `/api/health` reports `webhook_secret_configured: true` and `fulfillment_bucket_configured: true`.

## Paddle setup

1. In Paddle > Developer tools > Notifications, create a destination:
   - URL: `https://browserbuddy-website.mingxu1203.workers.dev/api/paddle/webhook`
   - Events: `transaction.completed`, `adjustment.created`, `adjustment.updated`
2. Copy that destination's endpoint secret key into the Cloudflare Worker secret `PADDLE_NOTIFICATION_SECRET`. Never put it in GitHub or browser-side JavaScript.
3. Use Paddle's webhook simulator to send a `transaction.completed` event and confirm the endpoint returns 2xx. The handler verifies `Paddle-Signature`, checks the configured price ID, and only then creates a download grant.

## Before enabling checkout

- Complete Paddle account/business verification. Domain Checkout approval alone is not account verification.
- Confirm the actual release DMG is uploaded and can be installed on a clean Mac.
- Confirm the R2 bucket exists and the Worker health endpoint reports the bindings configured.
- Send a Paddle webhook simulator event and verify the delivery succeeds.
- Test checkout with Paddle's supported test workflow before accepting customer payments.
- Only then set `checkoutEnabled: true` in `site-config.js`.

## Fulfillment behavior

- Only `transaction.completed` events with the configured BrowserBuddy price ID are fulfilled.
- Approved refunds and chargeback-related adjustments revoke the corresponding download grant.
- The webhook signature is checked against the raw request body before processing.
- The transaction-to-token mapping is idempotent, and each download token expires after 30 days.
- The R2 bucket remains private; the Worker streams the DMG only after validating a token.
- The success page waits briefly for the webhook before showing the download link.

This first version provides browser-based delivery after checkout. It does not send a separate email attachment or automated download email.
