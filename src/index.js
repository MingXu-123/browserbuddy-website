const encoder = new TextEncoder();

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}

async function verifyPaddleSignature(rawBody, header, secret) {
  if (!header || !secret) return false;
  const fields = Object.fromEntries(header.split(";").map(part => {
    const index = part.indexOf("=");
    return index < 0 ? [part.trim(), ""] : [part.slice(0, index).trim(), part.slice(index + 1).trim()];
  }));
  const timestamp = fields.ts;
  if (!timestamp || !/^\d+$/.test(timestamp)) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const signatures = header.split(";").map(part => part.trim()).filter(part => part.startsWith("h1=")).map(part => part.slice(3));
  if (!signatures.length) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(timestamp + ":" + rawBody));
  const expected = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  return signatures.some(signature => safeEqual(expected, signature.toLowerCase()));
}

async function handleWebhook(request, env) {
  const rawBody = await request.text();
  const signature = request.headers.get("Paddle-Signature");
  if (!(await verifyPaddleSignature(rawBody, signature, env.PADDLE_NOTIFICATION_SECRET))) {
    return json({ error: "Invalid webhook signature" }, 401);
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return json({ error: "Invalid JSON payload" }, 400);
  }

  if (!env.DOWNLOADS) return json({ error: "Fulfillment storage is not configured" }, 500);

  // Revoke access for approved full refunds and chargeback-related adjustments.
  if (event.event_type === "adjustment.created" || event.event_type === "adjustment.updated") {
    const adjustment = event.data || {};
    const shouldRevoke =
      adjustment.action === "chargeback" ||
      adjustment.action === "chargeback_warning" ||
      (adjustment.action === "refund" && adjustment.status === "approved" && adjustment.type === "full");
    if (shouldRevoke && adjustment.transaction_id) {
      const orderKey = "orders/" + adjustment.transaction_id + ".json";
      const orderObject = await env.DOWNLOADS.get(orderKey);
      if (orderObject) {
        const order = await orderObject.json();
        if (order.token) await env.DOWNLOADS.delete("tokens/" + order.token + ".json");
        await env.DOWNLOADS.delete(orderKey);
      }
    }
    return json({ received: true, revoked: shouldRevoke });
  }

  // A one-time software purchase only needs transaction.completed.
  if (event.event_type !== "transaction.completed") return json({ received: true, ignored: true });

  const transaction = event.data || {};
  const hasExpectedPrice = Array.isArray(transaction.items) && transaction.items.some(item =>
    item?.price?.id === env.PADDLE_PRICE_ID || item?.price_id === env.PADDLE_PRICE_ID
  );
  if (transaction.status !== "completed" || !transaction.id || !hasExpectedPrice) {
    return json({ received: true, ignored: true });
  }

  const orderKey = "orders/" + transaction.id + ".json";
  let orderObject = await env.DOWNLOADS.get(orderKey);
  let order;
  if (orderObject) {
    order = await orderObject.json();
  } else {
    const token = crypto.randomUUID();
    order = {
      transactionId: transaction.id,
      token,
      createdAt: new Date().toISOString(),
      expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000
    };
    await env.DOWNLOADS.put(orderKey, JSON.stringify(order), {
      httpMetadata: { contentType: "application/json" }
    });
    await env.DOWNLOADS.put("tokens/" + token + ".json", JSON.stringify({
      objectKey: env.DMG_OBJECT_KEY || "BrowserBuddy-2.3.1.dmg",
      expiresAt: order.expiresAt
    }), {
      httpMetadata: { contentType: "application/json" }
    });
  }

  return json({ received: true, fulfilled: true });
}

async function handleDownloadLink(url, env) {
  const transactionId = url.searchParams.get("transaction_id") || "";
  if (!/^txn_[a-zA-Z0-9]+$/.test(transactionId)) return json({ error: "Invalid transaction ID" }, 400);
  const object = await env.DOWNLOADS.get("orders/" + transactionId + ".json");
  if (!object) return json({ status: "pending" }, 202);
  const installer = await env.DOWNLOADS.head(env.DMG_OBJECT_KEY || "BrowserBuddy-2.3.1.dmg");
  if (!installer) return json({ status: "installer_missing" }, 503);
  const order = await object.json();
  if (!order.token || order.expiresAt < Date.now()) return json({ error: "Download link expired" }, 410);
  return json({ status: "ready", download_url: "/api/download?token=" + encodeURIComponent(order.token) });
}

async function handleDownload(url, env) {
  const token = url.searchParams.get("token") || "";
  if (!/^[a-f0-9-]{36}$/i.test(token)) return new Response("Not found", { status: 404 });
  const tokenObject = await env.DOWNLOADS.get("tokens/" + token + ".json");
  if (!tokenObject) return new Response("Not found", { status: 404 });
  const grant = await tokenObject.json();
  if (!grant.objectKey || grant.expiresAt < Date.now()) return new Response("Download link expired", { status: 410 });
  const file = await env.DOWNLOADS.get(grant.objectKey);
  if (!file) return json({ error: "The installer has not been uploaded yet" }, 503);

  const headers = new Headers();
  headers.set("content-type", "application/x-apple-diskimage");
  headers.set("content-disposition", 'attachment; filename="BrowserBuddy-2.3.1.dmg"');
  headers.set("cache-control", "private, no-store");
  if (file.size) headers.set("content-length", String(file.size));
  return new Response(file.body, { headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health" && request.method === "GET") {
      return json({
        ok: true,
        webhook_secret_configured: Boolean(env.PADDLE_NOTIFICATION_SECRET),
        fulfillment_bucket_configured: Boolean(env.DOWNLOADS),
        installer_uploaded: env.DOWNLOADS ? Boolean(await env.DOWNLOADS.head(env.DMG_OBJECT_KEY || "BrowserBuddy-2.3.1.dmg")) : false,
        price_configured: Boolean(env.PADDLE_PRICE_ID)
      });
    }

    if (url.pathname === "/api/paddle/webhook" && request.method === "POST") {
      return handleWebhook(request, env);
    }

    if (url.pathname === "/api/download-link" && request.method === "GET") {
      return handleDownloadLink(url, env);
    }

    if (url.pathname === "/api/download" && request.method === "GET") {
      return handleDownload(url, env);
    }

    return env.ASSETS.fetch(request);
  }
};
