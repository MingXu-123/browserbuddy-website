# BrowserBuddy Website

A bilingual (English / Simplified Chinese), responsive static landing page for BrowserBuddy.

## Deploy with Cloudflare Pages

This repository is a plain static HTML/CSS/JavaScript website. It has no framework, backend, build step, or required environment variables.

1. Sign in to the [Cloudflare dashboard](https://dash.cloudflare.com/).
2. Open **Workers & Pages** → **Create application** → **Pages** → **Import an existing Git repository**.
3. Connect the GitHub account that owns `MingXu-123/browserbuddy-website`, then select this repository.
4. Use these settings:
   - Project name: `browserbuddy-official` (if unavailable, choose another unique name such as `browserbuddy-mac`)
   - Production branch: `main`
   - Framework preset: `None`
   - Build command: `exit 0`
   - Build output directory: `.` (the repository root; this is where `index.html` lives)
   - Root directory: leave blank (repository root)
5. Select **Save and Deploy**. Cloudflare will publish the site at the `*.pages.dev` hostname assigned to the project.
6. Open the assigned URL and verify the home page, language switch, and both guide pages:
   - `/`
   - `/guide.html`
   - `/guide-en.html`

Cloudflare Pages Git integration automatically deploys future commits pushed to `main`.

## Add the macOS installer

The website is intentionally not presenting a fake download link. Publish the DMG separately as a GitHub Release:

1. Open **Releases → Draft a new release**.
2. Create a tag such as `v2.4.1` and attach the actual `BrowserBuddy.dmg`.
3. Publish the release and copy its asset URL.
4. Edit `site-config.js` and set `window.BROWSERBUDDY_DOWNLOAD_URL` to that URL.

Until the real DMG URL is configured, download buttons explain that the installer is not published yet.

## Files

- `index.html` — page structure and SEO metadata
- `styles.css` — responsive design
- `script.js` — language toggle, navigation, and download behavior
- `site-config.js` — installer URL configuration
- `guide.html` / `guide-en.html` — Chinese and English product guides
- `terms.html`, `privacy.html`, `refund.html` — Paddle review and customer-facing policies
- Public support contact: `browserbuddysupport@gmail.com`
- `assets/` — favicon

## Before public launch

- Verify the product claims and supported macOS versions.
- Publish the actual DMG and configure its release URL.
- Add a real support contact and privacy policy based on the product's actual data practices.
- Test installation on a clean Mac.
- Consider Developer ID signing and Apple notarization before broad distribution.
