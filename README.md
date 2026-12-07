# BrowserBuddy Website

A bilingual (English / Simplified Chinese), responsive static landing page for BrowserBuddy.

## Automatic deployment to the existing Cloudflare Worker

The repository is configured for Cloudflare Workers Builds. The Wrangler config uses the existing Worker name `browserbuddy-website` and serves the static website files from the repository root. Repository Markdown and the Wrangler config itself are excluded from public assets via `.assetsignore`.

Connect the existing Worker once:

1. Sign in to the [Cloudflare dashboard](https://dash.cloudflare.com/).
2. Open **Workers & Pages** and select the existing Worker named `browserbuddy-website`.
3. Open **Settings → Builds** and select **Connect** under Git Repository.
4. Authorize the Cloudflare GitHub app for the GitHub account containing `MingXu-123/browserbuddy-website`.
5. Select repository `MingXu-123/browserbuddy-website` and production branch `main`.
6. Use the repository root as the root directory. There is no build command; use the default deploy command `npx wrangler deploy`.
7. Save the settings and run the first build/deploy.

After the first successful connection, each commit pushed to `main` automatically triggers a build and deployment. Cloudflare documents this flow at https://developers.cloudflare.com/workers/ci-cd/builds/.

Important: the Worker name in the Cloudflare dashboard must match the `name` value in `wrangler.jsonc`. This repository is configured for the existing Worker name `browserbuddy-website`.

## Website pages

- `index.html` — bilingual product homepage
- `pricing.html` — public product pricing page
- `guide.html` / `guide-en.html` — Chinese and English product guides
- `terms.html` — Terms of Service
- `privacy.html` — Privacy Policy
- `refund.html` — Refund Policy
- `styles.css`, `script.js`, `site-config.js` — frontend assets and public checkout configuration
- `assets/` — favicon

## Paddle integration status

- Product: BrowserBuddy for macOS
- Price: one-time USD 1.00
- Price ID is stored in `site-config.js`
- The public client-side token is stored in `site-config.js`
- Checkout remains disabled until the website/domain approval, server-side webhook verification, and secure installer delivery are ready.
- Never add Paddle API secrets or notification destination secrets to this repository.

## Add the macOS installer

The website is intentionally not presenting a fake download link. Publish the actual DMG as a GitHub Release, then set `window.BROWSERBUDDY_DOWNLOAD_URL` in `site-config.js` to the release asset URL after verifying the installer is ready for distribution.

## Before public launch

- Verify product claims and supported macOS versions.
- Verify the legal pages against the application's actual data practices and seller details.
- Publish the actual DMG and configure secure post-purchase delivery.
- Add a real telephone support contact if Paddle requires one.
- Test installation on a clean Mac.
- Complete Paddle's website and seller verification.
