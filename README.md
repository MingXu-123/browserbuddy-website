# BrowserBuddy Website

A bilingual (English / Simplified Chinese), responsive static landing page for BrowserBuddy.

## Deploy with GitHub Pages

This site does not need a server, backend, or build command.

1. Open **Settings → Pages** in this repository.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Select branch `main` and folder `/ (root)`, then click **Save**.
4. GitHub Pages will publish the site at:
   `https://MingXu-123.github.io/browserbuddy-website/`

## Add the macOS installer

GitHub Pages is for the website files. Publish the DMG separately as a GitHub Release:

1. Open **Releases → Draft a new release**.
2. Create a tag such as `v1.0.0` and attach `BrowserBuddy.dmg`.
3. Publish the release and copy its asset URL.
4. Edit `site-config.js` and set `window.BROWSERBUDDY_DOWNLOAD_URL` to that URL.

Until the real DMG URL is configured, download buttons remain disabled.

## Files

- `index.html` — page structure and SEO metadata
- `styles.css` — responsive design
- `script.js` — language toggle, navigation, and download behavior
- `site-config.js` — installer URL configuration
- `assets/` — favicon and social-sharing image

## Before public launch

- Set the real DMG release URL.
- Verify product claims and supported macOS versions.
- Add a support contact and privacy policy if needed.
- Test installation on a clean Mac.
- Consider Developer ID signing and Apple notarization before broad distribution.
