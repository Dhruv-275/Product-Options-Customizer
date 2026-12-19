const DANGEROUS_TAG_REGEX =
  /<\s*(script|iframe|object|embed|applet|meta|link|style|form|input|button|textarea|select|svg|math|base)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;
const DANGEROUS_SELF_CLOSING_REGEX =
  /<\s*(script|iframe|object|embed|applet|meta|link|base|input|svg)[^>]*\/?\s*>/gi;
const EVENT_HANDLER_REGEX = /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const DANGEROUS_PROTOCOL_REGEX = /(?:href|src|action|formaction|xlink:href)\s*=\s*(?:"\s*(?:javascript|vbscript|data:text\/html)[^"]*"|'\s*(?:javascript|vbscript|data:text\/html)[^']*')/gi;

/**
 * Strictly sanitizes HTML content for static HTML fields so XSS payloads cannot execute.
 */
export function sanitizeHtml(input) {
  if (typeof input !== "string" || !input.trim()) return "";
  let clean = input
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(DANGEROUS_TAG_REGEX, "")
    .replace(DANGEROUS_SELF_CLOSING_REGEX, "")
    .replace(EVENT_HANDLER_REGEX, "")
    .replace(DANGEROUS_PROTOCOL_REGEX, ' href="#"');

  // Strip any remaining unclosed script/iframe tags
  clean = clean.replace(/<\s*\/?\s*(script|iframe|object|embed|style)\b[^>]*>/gi, "");
  return clean.trim();
}

const DISALLOWED_CSS_PATTERNS = [
  /@import/i,
  /expression\s*\(/i,
  /javascript\s*:/i,
  /vbscript\s*:/i,
  /behavior\s*:/i,
  /-moz-binding/i,
  /url\s*\(\s*['"]?\s*(?:javascript|data:text\/html)/i,
  /<\/?\s*style/i,
];

/**
 * Validates and sanitizes custom CSS authored by merchants in the Design tab.
 */
export function validateCustomCss(css) {
  if (!css || typeof css !== "string") {
    return { valid: true, sanitized: "", errors: [] };
  }
  const trimmed = css.trim();
  if (trimmed.length > 10000) {
    return {
      valid: false,
      sanitized: "",
      errors: ["Custom CSS must be 10,000 characters or fewer."],
    };
  }
  const errors = [];
  for (const pattern of DISALLOWED_CSS_PATTERNS) {
    if (pattern.test(trimmed)) {
      errors.push(`Disallowed CSS construct detected (${pattern.source}).`);
    }
  }
  if (errors.length > 0) {
    return { valid: false, sanitized: "", errors };
  }
  return { valid: true, sanitized: trimmed, errors: [] };
}

export function sanitizeFilename(name) {
  if (typeof name !== "string") return "file";
  const base = name.replace(/[/\\?%*:|"<>]/g, "_").replace(/\.\.+/g, ".").trim();
  return base.slice(0, 140) || "file";
}

export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Normalizes a Shopify GID or numeric ID to a consistent GID or numeric string for comparison.
 */
export function normalizeShopifyId(id) {
  if (!id) return "";
  const str = String(id).trim();
  const match = str.match(/\/(\d+)$/);
  return match ? match[1] : str;
}
