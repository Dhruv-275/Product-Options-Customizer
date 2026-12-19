import { describe, expect, it } from "vitest";
import crypto from "crypto";
import { sanitizeHtml, validateCustomCss } from "../../app/utils/sanitize.js";
import { evaluateConditions, validateConditionalGraph } from "../../app/utils/conditions.js";
import {
  validateFieldValue,
  validateOptionSetForPublish,
  validateUploadMetadata,
  verifyFileMagicBytes,
} from "../../app/utils/validation.js";
import { getTranslatedField, getTranslatedLabel } from "../../app/utils/translations.js";
import { verifyAppProxySignature, createSignedFileToken, verifySignedFileToken } from "../../app/services/proxyAuth.server.js";

describe("Sanitization, Validation, Conditions, Translations, and Security", () => {
  it("sanitizes dangerous HTML and rejects unsafe CSS", () => {
    const clean = sanitizeHtml(
      '<p onclick="alert(1)">Hello</p><script>evil()</script><a href="javascript:alert(2)">Link</a>',
    );
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("javascript:");
    expect(clean).toContain("<p>Hello</p>");

    expect(validateCustomCss("@import url(evil.css);").valid).toBe(false);
    expect(validateCustomCss(".pc-label { color: #111; }").valid).toBe(true);
  });

  it("validates field values and publish requirements including cycle detection", () => {
    expect(validateFieldValue({ type: "email", label: "Email" }, "bad-email")).toBeTruthy();
    expect(validateFieldValue({ type: "email", label: "Email" }, "ok@example.com")).toBeNull();
    expect(validateFieldValue({ type: "url", label: "URL" }, "javascript:alert(1)")).toBeTruthy();
    expect(validateFieldValue({ type: "url", label: "URL" }, "https://shopify.dev")).toBeNull();
    expect(
      validateFieldValue(
        { type: "dimension", label: "Size", minWidth: 5, maxWidth: 50, minHeight: 5, maxHeight: 50 },
        { width: 2, height: 10 },
      ),
    ).toBeTruthy();

    const badPublish = validateOptionSetForPublish({
      name: "",
      fields: [],
    });
    expect(badPublish.valid).toBe(false);

    const cycleErrors = validateConditionalGraph([
      {
        id: "a",
        fieldKey: "a",
        label: "A",
        conditions: { enabled: true, rules: [{ fieldKey: "b", operator: "equals", value: "1" }] },
      },
      {
        id: "b",
        fieldKey: "b",
        label: "B",
        conditions: { enabled: true, rules: [{ fieldKey: "a", operator: "equals", value: "1" }] },
      },
    ]);
    expect(cycleErrors.some((e) => e.includes("Circular"))).toBe(true);
  });

  it("evaluates conditional logic rules", () => {
    expect(
      evaluateConditions(
        {
          enabled: true,
          match: "all",
          rules: [
            { fieldKey: "gift", operator: "equals", value: "true" },
            { fieldKey: "qty", operator: "greater_than", value: "2" },
          ],
        },
        { gift: true, qty: 4 },
      ),
    ).toBe(true);
  });

  it("blocks executable uploads and verifies magic bytes", () => {
    const exeCheck = validateUploadMetadata({
      fileName: "malware.exe",
      mimeType: "application/x-msdownload",
      fileSize: 1024,
    });
    expect(exeCheck.valid).toBe(false);

    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(verifyFileMagicBytes(pngHeader, "image/png")).toBe(true);
    expect(verifyFileMagicBytes(Buffer.from("MZ\x90\x00"), "image/png")).toBe(false);
  });

  it("resolves translations with safe locale fallback", () => {
    const translations = {
      defaultLanguage: "en",
      labels: {
        en: { requiredFieldError: "Required" },
        fr: { requiredFieldError: "Champ requis" },
      },
      fields: {
        fr: {
          gift_note: {
            label: "Message cadeau",
            options: { yes: "Oui" },
          },
        },
      },
    };
    expect(getTranslatedLabel(translations, "requiredFieldError", "fr-CA")).toBe("Champ requis");
    expect(getTranslatedLabel(translations, "requiredFieldError", "de")).toBe("Required");

    const field = getTranslatedField(
      { id: "gift_note", label: "Gift Note", options: [{ value: "yes", label: "Yes" }] },
      translations,
      "fr-FR",
    );
    expect(field.label).toBe("Message cadeau");
    expect(field.options[0].label).toBe("Oui");
  });

  it("verifies Shopify App Proxy HMAC signatures and signed upload tokens", () => {
    process.env.SHOPIFY_API_SECRET = "test-secret-key";
    const shop = "demo-store.myshopify.com";
    const queryStr = `productId=123&shop=${shop}`;
    const sorted = `productId=123shop=${shop}`;
    const signature = crypto
      .createHmac("sha256", process.env.SHOPIFY_API_SECRET)
      .update(sorted)
      .digest("hex");

    const ok = verifyAppProxySignature(`https://app.example.com/api/proxy/config?${queryStr}&signature=${signature}`);
    expect(ok.valid).toBe(true);
    expect(ok.shop).toBe(shop);

    const tampered = verifyAppProxySignature(`https://app.example.com/api/proxy/config?productId=999&shop=${shop}&signature=${signature}`);
    expect(tampered.valid).toBe(false);

    const token = createSignedFileToken("up_123", shop);
    expect(verifySignedFileToken("up_123", shop, token)).toBe(true);
    expect(verifySignedFileToken("up_123", "other-shop.myshopify.com", token)).toBe(false);
  });
});
