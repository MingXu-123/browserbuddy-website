# BrowserBuddy China branch

The China site is published from public/ to CloudBase environment typical-halibut-d7fh9mvo4bcf84ee.
The overseas site remains on main and Cloudflare/Paddle. Do not connect the China deployment to the overseas Worker.

## Static deployment
- Repository: MingXu-123/browserbuddy-website
- Branch: china
- Target directory: ./
- Build/install commands: empty
- Artifact directory: ./public

## China checkout
- Product: BrowserBuddy macOS 2.4.1
- Price: CNY 1.00, one-time
- Payment: Alipay PC website payment; requires app approval and product signing.
- Backend source: cloudfunctions/alipay-api/
- Payment page: public/pricing.html
- Payment return page: public/payment-success.html
- Public browser config: public/site-config.js (no secrets; checkout disabled by default).

Important: do not enable real payments until Alipay product signing, app review, keys, HTTP Gateway routes, and end-to-end verification are complete. The previously exposed private key must be discarded and regenerated.

See cloudfunctions/alipay-api/README.md for setup.