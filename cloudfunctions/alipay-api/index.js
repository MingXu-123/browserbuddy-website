"use strict";

const http = require("node:http");
const crypto = require("node:crypto");
const cloudbase = require("@cloudbase/node-sdk");

const PORT = 9000;
const ENV_ID =
  process.env.TCB_ENV ||
  process.env.CLOUDBASE_ENV_ID ||
  "typical-halibut-d7fh9mvo4bcf84ee";

const ORDERS = "browserbuddy_orders";
const PRODUCT_TITLE = "BrowserBuddy macOS 应用 2.4.1";
const FIXED_AMOUNT = "1.00";
const PAID_STATES = new Set(["TRADE_SUCCESS", "TRADE_FINISHED"]);
const MAX_BODY_BYTES = 1024 * 1024;

let db = null;

/* ------------------------------------------------------------------ */
/* CloudBase SDK: HTTP Functions require explicit API Key credentials. */
/* ------------------------------------------------------------------ */

function getDatabase() {
  if (db) return db;

  const accessKey = process.env.CLOUDBASE_APIKEY;
  if (!accessKey) {
    throw new Error("CLOUDBASE_APIKEY is not configured for this HTTP function");
  }

  const app = cloudbase.init({
    env: ENV_ID,
    accessKey: accessKey
  });

  db = app.database();
  return db;
}

/* ------------------------------------------------------------------ */
/* HTTP helpers                                                        */
/* ------------------------------------------------------------------ */

function getHeader(headers, name) {
  if (!headers) return "";

  const key = Object.keys(headers).find(function (item) {
    return item.toLowerCase() === name.toLowerCase();
  });

  if (!key) return "";

  const value = headers[key];
  return Array.isArray(value) ? String(value[0] || "") : String(value || "");
}

function send(res, statusCode, body, headers) {
  if (res.writableEnded) return;

  res.writeHead(
    statusCode,
    Object.assign(
      {
        "cache-control": "no-store",
        "x-content-type-options": "nosniff"
      },
      headers || {}
    )
  );
  res.end(body);
}

function sendJson(res, statusCode, value, headers) {
  send(
    res,
    statusCode,
    JSON.stringify(value),
    Object.assign(
      { "content-type": "application/json; charset=utf-8" },
      headers || {}
    )
  );
}

function sendText(res, statusCode, value, headers) {
  send(
    res,
    statusCode,
    value,
    Object.assign(
      { "content-type": "text/plain; charset=utf-8" },
      headers || {}
    )
  );
}

function sendHtml(res, statusCode, value, headers) {
  send(
    res,
    statusCode,
    value,
    Object.assign(
      {
        "content-type": "text/html; charset=utf-8",
        "content-security-policy":
          "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action https://openapi.alipay.com https://openapi.alipaydev.com; base-uri 'none'; frame-ancestors 'none'",
        "referrer-policy": "no-referrer"
      },
      headers || {}
    )
  );
}

function sendRedirect(res, location) {
  send(res, 302, "", { location: location });
}

function corsHeaders(origin) {
  const allowedOrigin = process.env.ALIPAY_SITE_ORIGIN || "";

  if (!allowedOrigin || origin !== allowedOrigin) {
    return {};
  }

  return {
    "access-control-allow-origin": allowedOrigin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "Content-Type",
    "access-control-max-age": "600",
    "vary": "Origin"
  };
}

function isAllowedSiteRequest(origin, referer, siteOrigin) {
  if (!siteOrigin) return false;

  if (origin) {
    return origin === siteOrigin;
  }

  if (!referer) return false;

  try {
    return new URL(referer).origin === siteOrigin;
  } catch (_) {
    return false;
  }
}

function readRequestBody(req, maxBytes) {
  return new Promise(function (resolve, reject) {
    const chunks = [];
    let size = 0;
    let tooLarge = false;

    req.on("data", function (chunk) {
      size += chunk.length;

      if (size > maxBytes) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }

      if (!tooLarge) {
        chunks.push(chunk);
      }
    });

    req.on("end", function () {
      if (tooLarge) {
        const error = new Error("Request body too large");
        error.statusCode = 413;
        reject(error);
        return;
      }

      resolve(Buffer.concat(chunks).toString("utf8"));
    });

    req.on("error", reject);
  });
}

/* ------------------------------------------------------------------ */
/* Alipay configuration                                                */
/* ------------------------------------------------------------------ */

function parsePrivateKey(value, isBase64Encoded) {
  const raw = String(value || "").trim();
  if (!raw) return null;

  // Accept a Base64-encoded DER PKCS#8 key (the common Alipay key-tool
  // output), a Base64-encoded PEM file, or a directly supplied PEM key.
  if (isBase64Encoded) {
    const compact = raw.replace(/\\s+/g, "");
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(compact)) return null;

    const decoded = Buffer.from(compact, "base64");
    try {
      return crypto.createPrivateKey({
        key: decoded,
        format: "der",
        type: "pkcs8"
      });
    } catch (_) {}

    try {
      return crypto.createPrivateKey({
        key: decoded,
        format: "der",
        type: "pkcs1"
      });
    } catch (_) {}

    try {
      return crypto.createPrivateKey(
        decoded.toString("utf8").replace(/\\\\n/g, "\n").trim()
      );
    } catch (_) {
      return null;
    }
  }

  const pem = raw.replace(/\\\\n/g, "\n");
  try {
    return crypto.createPrivateKey(pem);
  } catch (_) {}

  // Also tolerate a raw Base64 DER value in the non-B64 variable.
  try {
    return crypto.createPrivateKey({
      key: Buffer.from(raw.replace(/\\s+/g, ""), "base64"),
      format: "der",
      type: "pkcs8"
    });
  } catch (_) {
    return null;
  }
}

function privateKeyObject() {
  if (process.env.ALIPAY_APP_PRIVATE_KEY_B64) {
    return parsePrivateKey(process.env.ALIPAY_APP_PRIVATE_KEY_B64, true);
  }
  return parsePrivateKey(process.env.ALIPAY_APP_PRIVATE_KEY || "", false);
}

function publicKeyPem() {
  const raw = String(process.env.ALIPAY_PUBLIC_KEY || "")
    .replace(/\\n/g, "\n")
    .trim();

  if (!raw) return "";
  if (raw.includes("-----BEGIN")) return raw;

  const compact = raw.replace(/\s+/g, "");
  const wrapped = compact.match(/.{1,64}/g);

  if (!wrapped) return "";

  return (
    "-----BEGIN PUBLIC KEY-----\n" +
    wrapped.join("\n") +
    "\n-----END PUBLIC KEY-----"
  );
}

function getConfig() {
  return {
    appId: process.env.ALIPAY_APP_ID || "",
    privateKey: privateKeyObject(),
    publicKey: publicKeyPem(),
    notifyUrl: process.env.ALIPAY_NOTIFY_URL || "",
    returnPage: process.env.ALIPAY_RETURN_PAGE || "",
    siteOrigin: process.env.ALIPAY_SITE_ORIGIN || "",
    apiBaseUrl: (process.env.ALIPAY_API_BASE_URL || "").replace(/\/+$/, ""),
    gateway:
      process.env.ALIPAY_GATEWAY_URL ||
      "https://openapi.alipay.com/gateway.do"
  };
}

function formatBeijingTimestamp() {
  const beijingTime = new Date(Date.now() + 8 * 60 * 60 * 1000);
  return beijingTime.toISOString().slice(0, 19).replace("T", " ");
}

/* ------------------------------------------------------------------ */
/* Alipay RSA2 signing and verification                                 */
/* ------------------------------------------------------------------ */

function canonicalParams(params) {
  return Object.keys(params)
    .filter(function (key) {
      return (
        key !== "sign" &&
        key !== "sign_type" &&
        params[key] !== undefined &&
        params[key] !== null &&
        params[key] !== ""
      );
    })
    .sort()
    .map(function (key) {
      return key + "=" + String(params[key]);
    })
    .join("&");
}

function signParams(params, privateKey) {
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(canonicalParams(params), "utf8");
  signer.end();
  return signer.sign(privateKey, "base64");
}

function verifyParams(params, publicKey) {
  if (!params.sign || params.sign_type !== "RSA2") {
    return false;
  }

  try {
    const verifier = crypto.createVerify("RSA-SHA256");
    verifier.update(canonicalParams(params), "utf8");
    verifier.end();

    return verifier.verify(
      publicKey,
      Buffer.from(params.sign, "base64")
    );
  } catch (_) {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Order and token helpers                                              */
/* ------------------------------------------------------------------ */

function newOrderNo() {
  return (
    "BB" +
    Date.now() +
    crypto.randomBytes(5).toString("hex").toUpperCase()
  );
}

function isValidOrderNo(orderNo) {
  return /^BB\d{13}[A-F0-9]{10}$/.test(orderNo || "");
}

function tokenMatches(expectedHash, token) {
  if (!expectedHash || !token || !/^[a-f0-9]{64}$/i.test(token)) {
    return false;
  }

  const actual = crypto.createHash("sha256").update(token).digest();
  const expected = Buffer.from(expectedHash, "hex");

  return (
    expected.length === actual.length &&
    crypto.timingSafeEqual(expected, actual)
  );
}

async function getOrder(orderNo) {
  const result = await getDatabase()
    .collection(ORDERS)
    .doc(orderNo)
    .get();

  const data = result && result.data;

  if (Array.isArray(data)) {
    return data[0] || null;
  }

  return data && typeof data === "object" ? data : null;
}

/* ------------------------------------------------------------------ */
/* HTML payment form                                                    */
/* ------------------------------------------------------------------ */

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, function (ch) {
    return {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[ch];
  });
}

function buildPaymentForm(params, gateway) {
  const fields = Object.entries(params)
    .map(function (entry) {
      return (
        '<input type="hidden" name="' +
        escapeHtml(entry[0]) +
        '" value="' +
        escapeHtml(entry[1]) +
        '">'
      );
    })
    .join("\n");

  return (
    '<!doctype html>' +
    '<html lang="zh-CN">' +
    "<head>" +
    '<meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    "<title>正在前往支付宝收银台</title>" +
    "<style>" +
    'body{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;' +
    "background:#f5f7fa;color:#182230;display:grid;min-height:100vh;" +
    "place-items:center;margin:0;padding:24px}" +
    "main{max-width:420px;background:white;padding:32px;border-radius:16px;" +
    "text-align:center;box-shadow:0 8px 32px #14213d12}" +
    "p{color:#667085;line-height:1.7}" +
    "button{border:0;border-radius:8px;background:#1677ff;color:white;" +
    "padding:12px 22px;font-size:15px}" +
    "</style>" +
    "</head>" +
    "<body>" +
    "<main>" +
    "<h2>正在前往支付宝收银台</h2>" +
    "<p>订单金额：¥1.00。请在支付宝页面完成付款。</p>" +
    '<form id="alipay" method="post" action="' +
    escapeHtml(gateway) +
    '">' +
    fields +
    '<button type="submit">继续前往支付宝</button>' +
    "</form>" +
    '<script>document.getElementById("alipay").submit();</script>' +
    "</main>" +
    "</body>" +
    "</html>"
  );
}

function makeReturnUrl(base, orderNo, token) {
  const url = new URL(base);
  url.searchParams.set("out_trade_no", orderNo);
  url.searchParams.set("token", token);
  return url.toString();
}

/* ------------------------------------------------------------------ */
/* Create Alipay payment                                                */
/* ------------------------------------------------------------------ */

async function handleCreatePayment(req, res, config, origin, cors) {
  if (process.env.ALIPAY_PAYMENTS_ENABLED !== "true") {
    sendHtml(
      res,
      503,
      "<!doctype html><meta charset=utf-8><title>支付暂未开放</title><p>支付宝支付尚未开放，请返回 BrowserBuddy 官网。</p>",
      cors
    );
    return;
  }

  const referer = getHeader(req.headers, "referer");

  if (!isAllowedSiteRequest(origin, referer, config.siteOrigin)) {
    sendJson(res, 403, { error: "Invalid request origin" }, cors);
    return;
  }

  if (
    !config.appId ||
    !config.privateKey ||
    !config.notifyUrl.startsWith("https://") ||
    !config.returnPage.startsWith("https://") ||
    !config.siteOrigin.startsWith("https://") ||
    !config.apiBaseUrl.startsWith("https://")
  ) {
    sendJson(
      res,
      503,
      { error: "Alipay server configuration is incomplete" },
      cors
    );
    return;
  }

  const orderNo = newOrderNo();
  const token = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  const expiresAt = Date.now() + 30 * 24 * 60 * 60 * 1000;

  await getDatabase()
    .collection(ORDERS)
    .doc(orderNo)
    .set({
      outTradeNo: orderNo,
      product: "browserbuddy_mac_2_4_1",
      subject: PRODUCT_TITLE,
      amount: FIXED_AMOUNT,
      currency: "CNY",
      status: "WAIT_BUYER_PAY",
      accessTokenHash: crypto
        .createHash("sha256")
        .update(token)
        .digest("hex"),
      createdAt: now.toISOString(),
      expiresAt: expiresAt
    });

  const params = {
    app_id: config.appId,
    method: "alipay.trade.page.pay",
    format: "JSON",
    charset: "utf-8",
    sign_type: "RSA2",
    timestamp: formatBeijingTimestamp(),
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

  sendHtml(
    res,
    200,
    buildPaymentForm(params, config.gateway),
    cors
  );
}

/* ------------------------------------------------------------------ */
/* Alipay asynchronous notification                                     */
/* ------------------------------------------------------------------ */

async function handleAlipayNotify(req, res, config) {
  if (!config.publicKey || !config.appId) {
    sendText(res, 500, "failure");
    return;
  }

  const rawBody = await readRequestBody(req, MAX_BODY_BYTES);
  const params = Object.fromEntries(
    new URLSearchParams(rawBody).entries()
  );

  if (!verifyParams(params, config.publicKey)) {
    sendText(res, 400, "failure");
    return;
  }

  if (params.app_id !== config.appId) {
    sendText(res, 400, "failure");
    return;
  }

  if (
    process.env.ALIPAY_SELLER_ID &&
    params.seller_id !== process.env.ALIPAY_SELLER_ID
  ) {
    sendText(res, 400, "failure");
    return;
  }

  if (!PAID_STATES.has(params.trade_status)) {
    sendText(res, 200, "success");
    return;
  }

  const orderNo = params.out_trade_no || "";

  if (!isValidOrderNo(orderNo)) {
    sendText(res, 400, "failure");
    return;
  }

  const order = await getOrder(orderNo);

  if (!order) {
    sendText(res, 404, "failure");
    return;
  }

  const receivedAmount = Number(params.total_amount);

  if (
    !Number.isFinite(receivedAmount) ||
    receivedAmount.toFixed(2) !== order.amount ||
    order.amount !== FIXED_AMOUNT
  ) {
    sendText(res, 400, "failure");
    return;
  }

  if (!params.trade_no) {
    sendText(res, 400, "failure");
    return;
  }

  // Alipay may retry notifications. Accept the same paid trade idempotently.
  if (order.status === "PAID") {
    const sameTrade = order.alipayTradeNo === params.trade_no;
    sendText(res, sameTrade ? 200 : 409, sameTrade ? "success" : "failure");
    return;
  }

  await getDatabase()
    .collection(ORDERS)
    .doc(orderNo)
    .update({
      status: "PAID",
      alipayTradeNo: params.trade_no,
      paidAt: params.gmt_payment || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

  sendText(res, 200, "success");
}

/* ------------------------------------------------------------------ */
/* Order status                                                         */
/* ------------------------------------------------------------------ */

async function handleOrderStatus(res, url, origin, config) {
  const cors = corsHeaders(origin);

  if (!cors["access-control-allow-origin"]) {
    sendJson(res, 403, { error: "Origin not allowed" });
    return;
  }

  const orderNo = url.searchParams.get("out_trade_no") || "";
  const token = url.searchParams.get("token") || "";

  if (!isValidOrderNo(orderNo)) {
    sendJson(res, 400, { error: "Invalid order number" }, cors);
    return;
  }

  const order = await getOrder(orderNo);

  if (!order || !tokenMatches(order.accessTokenHash, token)) {
    sendJson(res, 404, { error: "Order not found" }, cors);
    return;
  }

  if (Number(order.expiresAt) < Date.now()) {
    sendJson(res, 410, { error: "Order expired" }, cors);
    return;
  }

  const paid = order.status === "PAID";

  sendJson(
    res,
    200,
    {
      status: paid ? "PAID" : "PENDING",
      amount: order.amount,
      product: order.product,
      // API base URL already ends in /api; the gateway strips that prefix.
      download_url: paid
        ? config.apiBaseUrl +
          "/alipay/download?out_trade_no=" +
          encodeURIComponent(orderNo) +
          "&token=" +
          encodeURIComponent(token)
        : null
    },
    cors
  );
}

/* ------------------------------------------------------------------ */
/* Secure download redirect                                             */
/* ------------------------------------------------------------------ */

async function handleDownload(res, url) {
  const orderNo = url.searchParams.get("out_trade_no") || "";
  const token = url.searchParams.get("token") || "";

  if (!isValidOrderNo(orderNo)) {
    sendJson(res, 400, { error: "Invalid order number" });
    return;
  }

  const order = await getOrder(orderNo);

  if (!order || !tokenMatches(order.accessTokenHash, token)) {
    sendJson(res, 404, { error: "Order not found" });
    return;
  }

  if (order.status !== "PAID") {
    sendJson(res, 403, { error: "Payment not confirmed" });
    return;
  }

  if (Number(order.expiresAt) < Date.now()) {
    sendJson(res, 410, { error: "Download authorization expired" });
    return;
  }

  const downloadUrl = process.env.ALIPAY_DMG_DOWNLOAD_URL || "";

  if (!downloadUrl.startsWith("https://")) {
    sendJson(res, 503, {
      error: "Payment received; installer storage is not configured yet"
    });
    return;
  }

  sendRedirect(res, downloadUrl);
}

/* ------------------------------------------------------------------ */
/* Health checks                                                        */
/* ------------------------------------------------------------------ */

function handleHealth(res) {
  const config = getConfig();

  sendJson(res, 200, {
    ok: true,
    service: "browserbuddy-alipay-api",
    payments_enabled: process.env.ALIPAY_PAYMENTS_ENABLED === "true",
    app_id_configured: Boolean(config.appId),
    app_private_key_configured: Boolean(config.privateKey),
    alipay_public_key_configured: Boolean(config.publicKey),
    notify_url_configured: Boolean(config.notifyUrl),
    database_api_key_configured: Boolean(process.env.CLOUDBASE_APIKEY)
  });
}

async function handleDatabaseHealth(res) {
  try {
    const result = await getDatabase()
      .collection(ORDERS)
      .limit(1)
      .get();

    const rows =
      result && Array.isArray(result.data) ? result.data : [];

    sendJson(res, 200, {
      ok: true,
      database_connected: true,
      collection: ORDERS,
      query_succeeded: true,
      sample_count: rows.length
    });
  } catch (error) {
    console.error(
      "[browserbuddy-db-health]",
      error && error.stack ? error.stack : error
    );

    sendJson(res, 503, {
      ok: false,
      database_connected: false,
      collection: ORDERS,
      query_succeeded: false,
      error: "Database query failed; inspect Cloud Function logs."
    });
  }
}

/* ------------------------------------------------------------------ */
/* Temporary database write diagnostic                                 */
/* ------------------------------------------------------------------ */

function safeTokenEqual(expected, supplied) {
  if (!expected || !supplied) return false;

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(supplied, "utf8");

  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function extractDocument(result) {
  const data = result && result.data;

  if (Array.isArray(data)) {
    const document = data[0] || null;
    return document && typeof document === "object" && Object.keys(document).length > 0
      ? document
      : null;
  }

  return data && typeof data === "object" && Object.keys(data).length > 0
    ? data
    : null;
}

async function handleDatabaseWriteHealth(res) {
  const steps = {
    create: false,
    read: false,
    update: false,
    reread: false,
    delete: false,
    delete_verified: false
  };

  const docId =
    "bb_diag_" + Date.now() + "_" + crypto.randomBytes(8).toString("hex");
  const docRef = getDatabase().collection(ORDERS).doc(docId);
  const marker = crypto.randomBytes(16).toString("hex");
  let created = false;
  let removeAttempted = false;

  try {
    await docRef.set({
      diagnostic: true,
      status: "DIAGNOSTIC_CREATED",
      marker: marker,
      createdAt: new Date().toISOString()
    });
    created = true;
    steps.create = true;

    const firstRead = await docRef.get();
    const firstDocument = extractDocument(firstRead);
    steps.read = Boolean(
      firstDocument &&
      firstDocument.diagnostic === true &&
      firstDocument.marker === marker
    );

    if (!steps.read) {
      throw new Error("Database diagnostic read verification failed");
    }

    await docRef.update({
      status: "DIAGNOSTIC_UPDATED",
      marker: marker + "_updated",
      updatedAt: new Date().toISOString()
    });
    steps.update = true;

    const secondRead = await docRef.get();
    const secondDocument = extractDocument(secondRead);
    steps.reread = Boolean(
      secondDocument &&
      secondDocument.diagnostic === true &&
      secondDocument.status === "DIAGNOSTIC_UPDATED" &&
      secondDocument.marker === marker + "_updated"
    );

    if (!steps.reread) {
      throw new Error("Database diagnostic update verification failed");
    }

    await docRef.remove();
    removeAttempted = true;
    steps.delete = true;

    const afterDelete = await docRef.get();
    steps.delete_verified = !extractDocument(afterDelete);

    if (!steps.delete_verified) {
      throw new Error("Database diagnostic delete verification failed");
    }

    sendJson(res, 200, {
      ok: true,
      collection: ORDERS,
      message: "Temporary test document was created, read, updated, and deleted.",
      steps: steps,
      test_document_deleted: true
    });
  } catch (error) {
    console.error(
      "[browserbuddy-db-write-health]",
      error && error.stack ? error.stack : error
    );

    if (created && !removeAttempted) {
      try {
        await docRef.remove();
        removeAttempted = true;
        steps.delete = true;

        const afterCleanup = await docRef.get();
        steps.delete_verified = !extractDocument(afterCleanup);
      } catch (cleanupError) {
        console.error(
          "[browserbuddy-db-write-health-cleanup]",
          cleanupError && cleanupError.stack
            ? cleanupError.stack
            : cleanupError
        );
      }
    }

    sendJson(res, 503, {
      ok: false,
      collection: ORDERS,
      message: "Database write diagnostic did not complete successfully.",
      steps: steps,
      test_document_deleted: steps.delete_verified
    });
  }
}

/* ------------------------------------------------------------------ */
/* HTTP routes                                                         */
/* ------------------------------------------------------------------ */

// The existing gateway route is /api/ with path passthrough disabled.
// Therefore /api/alipay/create is forwarded to this server as /alipay/create.
// Both forms are accepted to make the service tolerant of either setting.
function routeIs(pathname, endpoint) {
  return pathname === endpoint || pathname === "/api" + endpoint;
}

async function handleRequest(req, res) {
  const method = String(req.method || "GET").toUpperCase();
  const url = new URL(req.url || "/", "http://localhost");
  const pathname = url.pathname.replace(/\/+$/, "") || "/";
  const origin = getHeader(req.headers, "origin");
  const cors = corsHeaders(origin);
  const config = getConfig();

  if (method === "OPTIONS") {
    if (!cors["access-control-allow-origin"]) {
      sendJson(res, 403, { error: "Origin not allowed" });
      return;
    }

    send(res, 204, "", cors);
    return;
  }

  // Temporary write test. It is disabled when real payments are enabled.
  if (pathname === "/db-write-health" || pathname === "/api/alipay/db-write-health") {
    if (method !== "POST") {
      sendJson(res, 405, { error: "Method not allowed" });
      return;
    }

    if (process.env.ALIPAY_PAYMENTS_ENABLED === "true") {
      sendJson(res, 404, { error: "Not found" });
      return;
    }

    const expectedToken = process.env.ALIPAY_DB_DIAGNOSTIC_TOKEN || "";
    const suppliedToken = getHeader(req.headers, "x-db-diagnostic-token");

    if (!safeTokenEqual(expectedToken, suppliedToken)) {
      sendJson(res, 403, { error: "Forbidden" });
      return;
    }

    await handleDatabaseWriteHealth(res);
    return;
  }

  if (
    method === "GET" &&
    (
      pathname === "/" ||
      pathname === "/health" ||
      pathname === "/alipay/health" ||
      pathname === "/api/alipay/health" ||
      pathname === "/api/health"
    )
  ) {
    handleHealth(res);
    return;
  }

  if (
    method === "GET" &&
    (
      pathname === "/db-health" ||
      pathname === "/alipay/db-health" ||
      pathname === "/api/alipay/db-health"
    )
  ) {
    await handleDatabaseHealth(res);
    return;
  }

  if (routeIs(pathname, "/alipay/create")) {
    if (method !== "POST") {
      sendJson(res, 405, { error: "Method not allowed" }, cors);
      return;
    }

    // The current checkout flow does not need a request body.
    await readRequestBody(req, MAX_BODY_BYTES);
    await handleCreatePayment(req, res, config, origin, cors);
    return;
  }

  if (routeIs(pathname, "/alipay/notify")) {
    if (method !== "POST") {
      sendText(res, 405, "Method not allowed");
      return;
    }

    await handleAlipayNotify(req, res, config);
    return;
  }

  if (routeIs(pathname, "/alipay/status")) {
    if (method !== "GET") {
      sendJson(res, 405, { error: "Method not allowed" }, cors);
      return;
    }

    await handleOrderStatus(res, url, origin, config);
    return;
  }

  if (routeIs(pathname, "/alipay/download")) {
    if (method !== "GET") {
      sendJson(res, 405, { error: "Method not allowed" }, cors);
      return;
    }

    await handleDownload(res, url);
    return;
  }

  sendJson(res, 404, { error: "Not found", path: pathname }, cors);
}

/* ------------------------------------------------------------------ */
/* Start the HTTP server                                                */
/* ------------------------------------------------------------------ */

const server = http.createServer(async function (req, res) {
  try {
    await handleRequest(req, res);
  } catch (error) {
    console.error(
      "[browserbuddy-alipay-api]",
      error && error.stack ? error.stack : error
    );

    if (!res.headersSent && !res.writableEnded) {
      const statusCode =
        error && Number.isInteger(error.statusCode)
          ? error.statusCode
          : 500;

      sendJson(res, statusCode, {
        error:
          statusCode === 413
            ? "Request body too large"
            : "Internal server error"
      });
    } else if (!res.writableEnded) {
      res.end();
    }
  }
});

server.requestTimeout = 30000;
server.headersTimeout = 10000;
server.keepAliveTimeout = 5000;

server.listen(PORT, "0.0.0.0", function () {
  console.log(
    "[browserbuddy-alipay-api] listening on 0.0.0.0:" + PORT
  );
});

server.on("error", function (error) {
  console.error("[browserbuddy-alipay-api] HTTP server error:", error);
  process.exit(1);
});
