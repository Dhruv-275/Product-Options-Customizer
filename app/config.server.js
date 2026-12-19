import path from "node:path";

/**
 * Centralized server-side environment configuration.
 * Never import this file from client components.
 */
export function getEnvConfig() {
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  return {
    mongoUri: process.env.MONGO_URI || "",
    mongoDbName: process.env.MONGO_DB_NAME || undefined,
    mongoAllowInsecureConnection:
      process.env.MONGO_ALLOW_INSECURE_CONNECTION === "true",

    shopifyApiKey: process.env.SHOPIFY_API_KEY || "",
    shopifyApiSecret: process.env.SHOPIFY_API_SECRET || "",
    shopifyScopes: process.env.SCOPES ? process.env.SCOPES.split(",") : [],
    shopifyAppUrl: process.env.SHOPIFY_APP_URL || "",
    shopCustomDomain: process.env.SHOP_CUSTOM_DOMAIN || "",
    authPathPrefix: process.env.AUTH_PATH_PREFIX || "/auth",

    appVersion: process.env.APP_VERSION || "1.0.0",
    proxyBasePath: process.env.PROXY_BASE_PATH || "/apps/customizer",

    uploadStorageDir: path.resolve(
      process.cwd(),
      process.env.UPLOAD_STORAGE_DIR || path.join("storage", "uploads"),
    ),
    defaultUploadMaxSizeMb: Math.max(
      1,
      Number(process.env.DEFAULT_UPLOAD_MAX_SIZE_MB || 15),
    ),

    addonProductTitle:
      process.env.ADDON_PRODUCT_TITLE || "Product Customization Add-On",
    addonUnitPrice: process.env.ADDON_UNIT_PRICE || "1.00",

    supportTeamEmail: process.env.SUPPORT_TEAM_EMAIL || "",
    supportRateLimitWindowMs: Math.max(
      1000,
      Number(process.env.SUPPORT_RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000),
    ),
    supportRateLimitMaxRequests: Math.max(
      1,
      Number(process.env.SUPPORT_RATE_LIMIT_MAX_REQUESTS || 5),
    ),

    smtp: {
      host: process.env.SMTP_HOST || "",
      port: smtpPort,
      secure: process.env.SMTP_SECURE === "true" || smtpPort === 465,
      user: process.env.SMTP_USER || "",
      pass: process.env.SMTP_PASS || "",
      from: process.env.SMTP_FROM || "",
    },
  };
}
