import crypto from "crypto";
import { getEnvConfig } from "../config.server.js";

function getAppSecret() {
  const { shopifyApiSecret } = getEnvConfig();
  if (!shopifyApiSecret) {
    throw new Error("Missing required environment variable: SHOPIFY_API_SECRET");
  }
  return shopifyApiSecret;
}

/**
 * Verifies Shopify App Proxy HMAC `signature` query parameter.
 * https://shopify.dev/docs/apps/build/online-store/app-proxies/authenticate-app-proxies
 */
export function verifyAppProxySignature(url) {
  const { shopifyApiSecret: secret } = getEnvConfig();
  if (!secret) {
    return { valid: false, shop: null, reason: "SHOPIFY_API_SECRET not configured" };
  }

  const parsed = typeof url === "string" ? new URL(url) : url;
  const params = parsed.searchParams;
  const signature = params.get("signature");
  const shop = params.get("shop");

  if (!signature || !shop) {
    return { valid: false, shop: null, reason: "Missing signature or shop parameter" };
  }

  const entries = [];
  for (const [key, value] of params.entries()) {
    if (key === "signature") continue;
    entries.push([key, value]);
  }

  // Group duplicate keys with commas, sort lexicographically by key=value
  const grouped = new Map();
  for (const [k, v] of entries) {
    if (!grouped.has(k)) grouped.set(k, []);
    grouped.get(k).push(v);
  }

  const sortedQuery = [...grouped.keys()]
    .sort()
    .map((k) => `${k}=${grouped.get(k).join(",")}`)
    .join("");

  const digest = crypto
    .createHmac("sha256", secret)
    .update(sortedQuery)
    .digest("hex");

  const sigBuf = Buffer.from(signature, "utf8");
  const digBuf = Buffer.from(digest, "utf8");
  const valid = sigBuf.length === digBuf.length && crypto.timingSafeEqual(sigBuf, digBuf);

  return {
    valid,
    shop: valid ? shop : null,
    reason: valid ? null : "Invalid proxy signature",
  };
}

export function createSignedFileToken(uploadId, shop) {
  const payload = `${shop}:${uploadId}`;
  return crypto.createHmac("sha256", getAppSecret()).update(payload).digest("hex");
}

export function verifySignedFileToken(uploadId, shop, token) {
  if (!token || !uploadId || !shop) return false;
  const expected = createSignedFileToken(uploadId, shop);
  const a = Buffer.from(String(token), "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function hashSensitiveIdentifier(value) {
  if (!value) return "";
  return crypto
    .createHmac("sha256", getAppSecret())
    .update(String(value))
    .digest("hex")
    .slice(0, 24);
}
