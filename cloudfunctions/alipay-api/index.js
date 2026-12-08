"use strict";

const crypto = require("node:crypto");
const cloudbase = require("@cloudbase/node-sdk");

const ENV_ID = process.env.TCB_ENV || process.env.CLOUDBASE_ENV_ID || "typical-halibut-d7fh9mvo4bcf84ee";
const app = cloudbase.init({ env: cloudbase.SYMBOL_CURRENT_ENV || ENV_ID });
const db = app.database();

const ORDERS = "browserbuddy_orders";
const PRODUCT_TITLE = "BrowserBuddy macOS 应用 2.4.1";
const FIXED_AMOUNT = "1.00";
const PAID_STATES = new Set(["TRADE_SUCCESS", "TRADE_FINISHED"]);

function getHeader(headers, name) {
  if (!headers) return "";
  const key = Object.keys(headers).find(function (k) { return k.toLowerCase() === name.toLowerCase(); });
  return key ? String(headers[key] || "") : "";
}

function json(statusCode, value, extraHeaders) {
  return {
    statusCode: statusCode,
    headers: Object.assign({
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }, extraHeaders || {}),
    body: JSON.stringify(value)
  };
}

function text(statusCode, value) {
  return {
    statusCode: statusCode,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    body: value
  };
}

function html(statusCode, value) {
  return {
    statusCode: statusCode,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action https://openapi.alipay.com https://openapi.alipaydev.com; base-uri 'none'; frame-ancestors 'none'",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer"
    },
    body: value
  };
}

function decodeBody(event) {
  const body = event && typeof event.body === "string" ? event.body : "";
  return event && event.isBase64Encoded ? Buffer.from(body, "base64").toString("utf8") : body;
}

function corsHeaders(origin) {
  const allowed = process.env.ALIPAY_SITE_ORIGIN || "";
  if (!allowed || origin !== allowed) return {};
  return {
    "access-control-allow-origin": allowed,
    "access-control-allow-methods": "GET, OPTIONS",
    "access-control-allow-headers": "Content-Type",
    "vary": "Origin"
  };
}

function privateKeyPem() {
  if (process.env.ALIPAY_APP_PRIVATE_KEY_B64) {
    return Buffer.from(process.env.ALIPAY_APP_PRIVATE_KEY_B64, "base64").toString("utf8");
  }
  return String(process.env.ALIPAY_APP_PRIVATE_KEY || "").replace(/\\n/g, "\n");
}

function publicKeyPem() {
  const raw = String(process.env.ALIPAY_PUBLIC_KEY || "").replace(/\\n/g, "\n").trim();
  if (!raw) return "";
  if (raw.includes("-----BEGIN")) return raw;
  const wrapped = raw.match(/.{1,64}/g).join("\n");
  return "-----BEGIN PUBLIC KEY-----\n" + wrapped + "\n-----END PUBLIC KEY-----";
}

function getConfig() {
  return {
    appId: process.env.ALIPAY_APP_ID || "",
    privateKey: privateKeyPem(),
    publicKey: publicKeyPem(),
    notifyUrl: process.env.ALIPAY_NOTIFY_URL || "",
    returnPage: process.env.ALIPAY_RETURN_PAGE || "",
    siteOrigin: process.env.ALIPAY_SITE_ORIGIN || "",
    apiBaseUrl: (process.env.ALIPAY_API_BASE_URL || "").replace(/\\/+$/, ""),
    gateway: process.env.ALIPAY_GATEWAY_URL || "https://openapi.alipay.com/gateway.do"
  };
}

function canonicalParams(params) {
  return Object.keys(params)
    .filter(function (key) {
      return key !== "sign" && key !== "sign_type" && params[key] !== undefined && params[key] !== null && params[key] !== "";
    })
    .sort()
    .map(function (key) { return key + "=" + params[key]; })
    .join("&");
}

function signParams(params, privateKey) {
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(canonicalParams(params), "utf8");
  signer.end();
  return signer.sign(privateKey, "base64");
}

function verifyParams(params, publicKey) {
  if (!params.sign || params.sign_type !== "RSA2") return false;
  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(canonicalParams(params), "utf8");
  verifier.end();
  try {
    return verifier.verify(publicKey, Buffer.from(params.sign, "base64"));
  } catch (_) {
    return false;
  }
}

function tokenMatches(expectedHash, token) {
  if (!expectedHash || !token || !/^[a-f0-9]{64}$/i.test(token)) return false;
  const actual = crypto.createHash("sha256").update(token).digest();
  const expected = Buffer.from(expectedHash, "hex");
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, function (ch) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
  });
}

function buildPaymentForm(params, gateway) {
  const fields = Object.entries(params).map(function (entry) {
    return '<input type="hidden" name="' + escapeHtml(entry[0]) + '" value="' + escapeHtml(entry[1]) + '">';
  }).join("\n");
  return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>正在前往支付宝收银台</title><style>body{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;background:#f5f7fa;color:#182230;display:grid;min-height:100vh;place-items:center;margin:0;padding:24px}main{max-width:420px;background:white;padding:32px;border-radius:16px;text-align:center;box-shadow:0 8px 32px #14213d12}p{color:#667085;line-height:1.7}button{border:0;border-radius:8px;background:#1677ff;color:white;padding:12px 22px;font-size:15px}</style></head><body><main><h2>正在前往支付宝收银台</h2><p>订单金额：¥1.00。请在支付宝页面完成付款。</p><form id="alipay" method="post" action="' + escapeHtml(gateway) + '">' + fields + '<button type="submit">继续前往支付宝</button></form><script>document.getElementById("alipay").submit();</script></main></body></html>';
}

function makeReturnUrl(base, orderNo, token) {
  const url = new URL(base);
  url.searchParams.set("out_trade_no", orderNo);
  url.searchParams.set("token", token);
  return url.toString();
}

function newOrderNo() {
  return "BB" + Date.now() + crypto.randomBytes(5).toString("hex").toUpperCase();
}

async function getOrder(orderNo) {
  const result = await db.collection(ORDERS).doc(orderNo).get();
  const data = result && result.data;
  if (Array.isArray(data)) return data[0] || null;
  return data && typeof data === "object" ? data : null;
}

async function createPayment(event, config) {
  if (process.env.ALIPAY_PAYMENTS_ENABLED !== "true") {
    return html(503, "<!doctype html><meta charset=utf-8><title>支付暂未开放</title><p>支付宝支付尚未开放，请返回 BrowserBuddy 官网。</p>");
  }

  const origin = getHeader(event.headers, "origin");
  const referer = getHeader(event.headers, "referer");
  if (origin !== config.siteOrigin && !referer.startsWith(config.siteOrigin + "/")) {
    return json(403, { error: "Invalid request origin" });
  }

  if (!config.appId || !config.privateKey.includes("BEGIN") || !config.notifyUrl.startsWith("https://") ||
      !config.returnPage.startsWith("https://") || !config.siteOrigin.startsWith("https://") ||
      !config.apiBaseUrl.startsWith("https://")) {
    return json(503, { error: "Alipay server configuration is incomplete" });
  }

  const orderNo = newOrderNo();
  const token = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  const expiresAt = Date.now() + 30 * 24 * 60 * 60 * 1000;

  await db.collection(ORDERS).doc(orderNo).set({
    outTradeNo: orderNo,
    product: "browserbuddy_mac_2_4_1",
    subject: PRODUCT_TITLE,
    amount: FIXED_AMOUNT,
    currency: "CNY",
    status: "WAIT_BUYER_PAY",
    accessTokenHash: crypto.createHash("sha256").update(token).digest("hex"),
    createdAt: now.toISOString(),
    expiresAt: expiresAt
  });

  const params = {
    app_id: config.appId,
    method: "alipay.trade.page.pay",
    format: "JSON",
    charset: "utf-8",
    sign_type: "RSA2",
    timestamp: now.toISOString().replace("T", " ").slice(0, 19),
    version: "1.0",
    notify_url: config.notifyUrl,
    return_url: makeReturnUrl(config.returnPage, orderNo, token),
    biz_content: JSON.stringify({
      out_trade_no: orderNo,
      product_code: "FAST_INSTANT_TRADE_PAY",
      total_amount: FIXED_AMOUNT,
      subject: PRODUCT_TITLE,
      body: "BrowserBuddy macOS 桌面应用 2.4.1，一次性购买",
      timeout_express: "15m"
    })
  };
  params.sign = signParams(params, config.privateKey);
  return html(200, buildPaymentForm(params, config.gateway));
}

async function handleNotify(event, config) {
  if (!config.publicKey || !config.appId) return text(500, "failure");
  const params = Object.fromEntries(new URLSearchParams(decodeBody(event)).entries());

  if (!verifyParams(params, config.publicKey)) return text(400, "failure");
  if (params.app_id !== config.appId) return text(400, "failure");
  if (process.env.ALIPAY_SELLER_ID && params.seller_id !== process.env.ALIPAY_SELLER_ID) {
    return text(400, "failure");
  }
  if (!PAID_STATES.has(params.trade_status)) return text(200, "success");

  const orderNo = params.out_trade_no || "";
  if (!/^BB\d{13}[A-F0-9]{10}$/.test(orderNo)) return text(400, "failure");
  const order = await getOrder(orderNo);
  if (!order) return text(404, "failure");
  if (Number(params.total_amount).toFixed(2) !== order.amount || order.amount !== FIXED_AMOUNT) {
    return text(400, "failure");
  }
  if (!params.trade_no) return text(400, "failure");
  if (order.status === "PAID") {
    return order.alipayTradeNo === params.trade_no ? text(200, "success") : text(409, "failure");
  }

  await db.collection(ORDERS).doc(orderNo).update({
    status: "PAID",
    alipayTradeNo: params.trade_no,
    paidAt: params.gmt_payment || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  });
  return text(200, "success");
}

async function handleStatus(origin, config, query) {
  const cors = corsHeaders(origin);
  if (!cors["access-control-allow-origin"]) return json(403, { error: "Origin not allowed" });
  const orderNo = query.out_trade_no || "";
  const token = query.token || "";
  if (!/^BB\d{13}[A-F0-9]{10}$/.test(orderNo)) return json(400, { error: "Invalid order number" }, cors);
  const order = await getOrder(orderNo);
  if (!order || !tokenMatches(order.accessTokenHash, token)) return json(404, { error: "Order not found" }, cors);
  if (order.expiresAt < Date.now()) return json(410, { error: "Order expired" }, cors);
  const paid = order.status === "PAID";
  return json(200, {
    status: paid ? "PAID" : "PENDING",
    amount: order.amount,
    product: order.product,
    download_url: paid ? config.apiBaseUrl + "/api/alipay/download?out_trade_no=" + encodeURIComponent(orderNo) + "&token=" + encodeURIComponent(token) : null
  }, cors);
}

async function handleDownload(query) {
  const orderNo = query.out_trade_no || "";
  const token = query.token || "";
  if (!/^BB\d{13}[A-F0-9]{10}$/.test(orderNo)) return json(400, { error: "Invalid order number" });
  const order = await getOrder(orderNo);
  if (!order || !tokenMatches(order.accessTokenHash, token)) return json(404, { error: "Order not found" });
  if (order.status !== "PAID") return json(403, { error: "Payment not confirmed" });
  if (order.expiresAt < Date.now()) return json(410, { error: "Download authorization expired" });
  const downloadUrl = process.env.ALIPAY_DMG_DOWNLOAD_URL || "";
  if (!downloadUrl.startsWith("https://")) {
    return json(503, { error: "Payment received; installer storage is not configured yet" });
  }
  return { statusCode: 302, headers: { location: downloadUrl, "cache-control": "no-store" }, body: "" };
}

async function handleDatabaseHealth() {
  try {
    // Read-only connectivity check: do not expose order contents.
    const result = await db.collection(ORDERS).limit(1).get();
    const rows = result && Array.isArray(result.data) ? result.data : [];
    return json(200, {
      ok: true,
      database_connected: true,
      collection: ORDERS,
      query_succeeded: true,
      sample_count: rows.length
    });
  } catch (error) {
    console.error("[browserbuddy-db-health]", error && error.stack ? error.stack : error);
    return json(503, {
      ok: false,
      database_connected: false,
      collection: ORDERS,
      query_succeeded: false,
      error: "Database query failed; inspect Cloud Function logs."
    });
  }
}

exports.main = async function (event) {
  try {
    const method = String(event.httpMethod || event.requestContext?.http?.method || "GET").toUpperCase();
    const path = event.path || event.rawPath || "/";
    const origin = getHeader(event.headers, "origin");
    const query = event.queryStringParameters || {};
    const config = getConfig();

    if (method === "OPTIONS") {
      const cors = corsHeaders(origin);
      return cors["access-control-allow-origin"]
        ? { statusCode: 204, headers: cors, body: "" }
        : json(403, { error: "Origin not allowed" });
    }
    if (path === "/db-health" || path === "/api/alipay/db-health") {
      return await handleDatabaseHealth();
    }
    if (path === "/health" || path === "/api/alipay/health") {
      return json(200, {
        ok: true,
        payments_enabled: process.env.ALIPAY_PAYMENTS_ENABLED === "true",
        app_id_configured: Boolean(config.appId),
        app_private_key_configured: Boolean(config.privateKey),
        alipay_public_key_configured: Boolean(config.publicKey),
        notify_url_configured: Boolean(config.notifyUrl),
        database_sdk_loaded: Boolean(db)
      });
    }
    if (path === "/api/alipay/create" && method === "POST") return await createPayment(event, config);
    if (path === "/api/alipay/notify" && method === "POST") return await handleNotify(event, config);
    if (path === "/api/alipay/status" && method === "GET") return await handleStatus(origin, config, query);
    if (path === "/api/alipay/download" && method === "GET") return await handleDownload(query);
    return json(404, { error: "Not found" });
  } catch (error) {
    console.error("[browserbuddy-alipay-api]", error && error.stack ? error.stack : error);
    return json(500, { error: "Internal server error" });
  }
};
