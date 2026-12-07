// BrowserBuddy website configuration.
// Public browser-side settings only. Never place Paddle API keys or webhook secrets here.
window.BROWSERBUDDY_DOWNLOAD_URL = '';

window.BROWSERBUDDY_PADDLE = {
  environment: 'production',
  clientToken: '', // Add the Paddle live client-side token after website approval.
  priceId: 'pri_01m97r57z7yb7tt0dwdyeqtqsa',
  checkoutEnabled: false // Keep disabled until webhook verification and secure download delivery are ready.
};
