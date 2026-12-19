import { useEffect, useRef, useState } from "react";
import { useFetcher, useLoaderData } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { getEnvConfig } from "../config.server";
import { sendSupportEmail } from "../services/supportService.server";
import merchantInfoModel from "../model/merchantInfoModel";

export const loader = async ({ request }) => {
  const { session } = await authenticate.admin(request);
  const merchant = await merchantInfoModel.findOne({ shop: session.shop }).lean();
  const { appVersion } = getEnvConfig();

  return {
    shop: session.shop,
    defaultName: merchant?.shopOwnerName || "",
    defaultEmail: merchant?.email || "",
    appVersion,
  };
};

export const action = async ({ request }) => {
  const { session } = await authenticate.admin(request);
  const body = await request.json().catch(() => ({}));

  try {
    const result = await sendSupportEmail({
      shop: session.shop,
      name: body.name,
      email: body.email,
      subject: body.subject,
      category: body.category,
      message: body.message,
      honeypot: body.website || "",
      attachments: Array.isArray(body.attachments) ? body.attachments : [],
    });
    return Response.json({ ok: true, submittedAt: result.submittedAt });
  } catch (err) {
    return Response.json(
      { ok: false, error: err.message, validationErrors: err.validationErrors || [] },
      { status: 400 },
    );
  }
};

export default function ContactPage() {
  const { shop, defaultName, defaultEmail, appVersion } = useLoaderData();
  const fetcher = useFetcher();
  const shopify = useAppBridge();
  const fileInputRef = useRef(null);

  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("setup_help");
  const [message, setMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  useEffect(() => {
    if (fetcher.data?.ok) {
      shopify.toast.show("Support request sent successfully");
      setSubject("");
      setCategory("setup_help");
      setMessage("");
      setAttachment(null);
      setUploadError("");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } else if (fetcher.data?.error) {
      shopify.toast.show(fetcher.data.error, { isError: true });
    }
  }, [fetcher.data, shopify]);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError("");
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("fieldId", "support_attachment");
      formData.append("allowedTypes", "image/png,image/jpeg,image/webp,application/pdf");
      formData.append("maxFileSizeMb", "5");

      const res = await fetch("/api/uploads", { method: "POST", body: formData });
      const data = await res.json();
      if (!data.ok) {
        setUploadError(data.error || "Upload failed");
      } else {
        setAttachment(data.file);
      }
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const isSubmitting = fetcher.state !== "idle";

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isSubmitting || uploading) return;

    fetcher.submit(
      JSON.stringify({
        name,
        email,
        subject,
        category,
        message,
        website: honeypot,
        attachments: attachment ? [attachment] : [],
      }),
      { method: "POST", encType: "application/json" },
    );
  };

  return (
    <s-page heading="Contact Us & Support">
      <s-section>
        <div className="pc-grid-2">
          {/* Support Form */}
          <div className="pc-card">
            <h2 style={{ margin: "0 0 6px", fontSize: 16 }}>Submit a Support Request</h2>
            <p className="pc-help" style={{ marginBottom: 14 }}>
              Store: <strong>{shop}</strong> · Typical response time: 1 business day
            </p>

            {fetcher.data?.error && (
              <div
                style={{
                  padding: 10,
                  marginBottom: 12,
                  background: "var(--pc-critical-bg)",
                  border: "1px solid #f3b5ac",
                  borderRadius: 6,
                  fontSize: 13,
                  color: "var(--pc-critical)",
                }}
              >
                {fetcher.data.error}
              </div>
            )}

            {fetcher.data?.ok && (
              <div
                style={{
                  padding: 10,
                  marginBottom: 12,
                  background: "var(--pc-success-bg)",
                  border: "1px solid #9bd1b9",
                  borderRadius: 6,
                  fontSize: 13,
                }}
              >
                <strong>Support request sent!</strong> Our support team has received your message and will reply to your email shortly.
              </div>
            )}

            <form onSubmit={handleSubmit}>
              {/* Honeypot anti-spam field */}
              <div style={{ display: "none" }} aria-hidden="true">
                <input
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              <div className="pc-field">
                <label className="pc-label" htmlFor="sup-name">Name *</label>
                <input
                  id="sup-name"
                  className="pc-input"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="pc-field">
                <label className="pc-label" htmlFor="sup-email">Email *</label>
                <input
                  id="sup-email"
                  type="email"
                  className="pc-input"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="pc-field">
                <label className="pc-label" htmlFor="sup-cat">Issue Category *</label>
                <select
                  id="sup-cat"
                  className="pc-select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="setup_help">Setup &amp; Onboarding Help</option>
                  <option value="theme_integration">Theme App Extension Integration</option>
                  <option value="pricing_calculation">Pricing &amp; Dimension Calculations</option>
                  <option value="file_uploads">File Uploads</option>
                  <option value="bug_report">Bug Report</option>
                  <option value="feature_request">Feature Request</option>
                  <option value="billing">Billing</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="pc-field">
                <label className="pc-label" htmlFor="sup-sub">Subject *</label>
                <input
                  id="sup-sub"
                  className="pc-input"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                />
              </div>
              <div className="pc-field">
                <label className="pc-label" htmlFor="sup-msg">Message *</label>
                <textarea
                  id="sup-msg"
                  className="pc-textarea"
                  rows={5}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
              </div>
              {/* <div className="pc-field">
                <label className="pc-label" htmlFor="sup-att">Optional Attachment (PNG, JPG, WebP, PDF, max 5MB)</label>
                <input
                  ref={fileInputRef}
                  id="sup-att"
                  type="file"
                  onChange={handleFileChange}
                  disabled={uploading || isSubmitting}
                />
                {uploading && <span className="pc-help">Uploading attachment...</span>}
                {uploadError && <span style={{ fontSize: 12, color: "var(--pc-critical)" }}>{uploadError}</span>}
                {attachment && (
                  <span className="pc-help">
                    Attached: <strong>{attachment.originalName}</strong> ({Math.round(attachment.fileSize / 1024)} KB)
                  </span>
                )}
              </div> */}

              <button type="submit" className="pc-btn pc-btn-primary" disabled={isSubmitting || uploading}>
                {isSubmitting ? "Sending..." : "Submit Support Request"}
              </button>
            </form>
          </div>

          {/* Troubleshooting & Documentation */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="pc-card">
              <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>Troubleshooting &amp; Documentation</h3>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.65 }}>
                <li>
                  <strong>Options not showing on product page?</strong> Ensure the option set status is{" "}
                  <strong>Active</strong>, the product/collection is assigned, and the{" "}
                  <code>Product Custom Options</code> block is added in Theme Customizer.
                </li>
                <li>
                  <strong>Add-on price not added to checkout total?</strong> Enable{" "}
                  <em>Charge via Linked Shopify Add-On Variant</em> in Settings → Cart &amp; Pricing.
                </li>
                <li>
                  <strong>App Version:</strong> v{appVersion} (React Router + Shopify App Bridge v4)
                </li>
              </ul>
            </div>
          </div>
        </div>
      </s-section>
    </s-page>
  );
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
