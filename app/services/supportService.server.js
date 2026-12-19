import nodemailer from "nodemailer";
import { getEnvConfig } from "../config.server.js";
import { getAuthorizedUploadStream } from "./uploadService.server.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const VALID_CATEGORIES = new Set([
  "setup_help",
  "theme_integration",
  "pricing_calculation",
  "file_uploads",
  "bug_report",
  "feature_request",
  "billing",
  "other",
]);

const recentSubmissionsByShop = new Map();

function checkRateLimit(shop) {
  const { supportRateLimitWindowMs, supportRateLimitMaxRequests } = getEnvConfig();
  const now = Date.now();
  const timestamps = (recentSubmissionsByShop.get(shop) || []).filter(
    (ts) => now - ts < supportRateLimitWindowMs,
  );
  if (timestamps.length >= supportRateLimitMaxRequests) {
    throw new Error(
      "Too many support requests submitted recently. Please wait before submitting again.",
    );
  }
  timestamps.push(now);
  recentSubmissionsByShop.set(shop, timestamps);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function createSmtpTransport() {
  const { smtp } = getEnvConfig();
  const { host, port, secure, user, pass } = smtp;

  if (!host || !user || !pass) {
    throw new Error(
      "Support email delivery is not configured on the server (missing SMTP_HOST, SMTP_USER, or SMTP_PASS).",
    );
  }

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });
}

export async function sendSupportEmail({
  shop,
  name,
  email,
  subject,
  category,
  message,
  honeypot = "",
  attachments = [],
}) {
  if (honeypot && String(honeypot).trim() !== "") {
    throw new Error("Spam verification failed.");
  }

  const cleanName = String(name || "").trim();
  const cleanEmail = String(email || "").trim();
  const cleanSubject = String(subject || "").trim();
  const cleanMessage = String(message || "").trim();
  const cleanCategory = VALID_CATEGORIES.has(category) ? category : "other";

  const errors = [];
  if (cleanName.length < 2) errors.push("Please provide your name.");
  if (!EMAIL_REGEX.test(cleanEmail)) errors.push("Please provide a valid email address.");
  if (cleanSubject.length < 3) errors.push("Please enter a subject (at least 3 characters).");
  if (cleanMessage.length < 10) errors.push("Please describe your request (at least 10 characters).");

  if (errors.length > 0) {
    const err = new Error(errors.join(" "));
    err.validationErrors = errors;
    throw err;
  }

  checkRateLimit(shop);

  const submittedAt = new Date().toISOString();
  const resolvedAttachments = [];
  const attachmentNames = [];

  for (const att of Array.isArray(attachments) ? attachments : []) {
    if (!att?.id) continue;
    const loaded = await getAuthorizedUploadStream({
      uploadId: att.id,
      shop,
      isAuthenticatedAdmin: true,
    });
    if (loaded) {
      resolvedAttachments.push({
        filename: loaded.doc.originalName,
        content: loaded.data,
        contentType: loaded.doc.mimeType,
      });
      attachmentNames.push(loaded.doc.originalName);
    } else if (att.originalName) {
      attachmentNames.push(att.originalName);
    }
  }

  const envConfig = getEnvConfig();
  const supportTeamEmail = envConfig.supportTeamEmail;
  if (!supportTeamEmail) {
    throw new Error("Support team email is not configured on the server (missing SUPPORT_TEAM_EMAIL).");
  }

  const transporter = createSmtpTransport();
  const fromAddress = envConfig.smtp.from || envConfig.smtp.user || supportTeamEmail;

  const textBody = [
    "New Support Request",
    "===================",
    `Shopify Store Domain: ${shop}`,
    `Customer Name: ${cleanName}`,
    `Customer Email: ${cleanEmail}`,
    `Category: ${cleanCategory}`,
    `Subject: ${cleanSubject}`,
    `Submitted At: ${submittedAt}`,
    `Attachments: ${attachmentNames.length > 0 ? attachmentNames.join(", ") : "None"}`,
    "",
    "Message:",
    cleanMessage,
  ].join("\n");

  const htmlBody = `
    <h2>New Support Request</h2>
    <table cellpadding="6" cellspacing="0" border="0" style="border-collapse: collapse; font-family: sans-serif; font-size: 14px;">
      <tr><td><strong>Shopify Store Domain:</strong></td><td>${escapeHtml(shop)}</td></tr>
      <tr><td><strong>Customer Name:</strong></td><td>${escapeHtml(cleanName)}</td></tr>
      <tr><td><strong>Customer Email:</strong></td><td>${escapeHtml(cleanEmail)}</td></tr>
      <tr><td><strong>Category:</strong></td><td>${escapeHtml(cleanCategory)}</td></tr>
      <tr><td><strong>Subject:</strong></td><td>${escapeHtml(cleanSubject)}</td></tr>
      <tr><td><strong>Submission Date &amp; Time:</strong></td><td>${escapeHtml(submittedAt)}</td></tr>
      <tr><td><strong>Attachments:</strong></td><td>${escapeHtml(attachmentNames.length > 0 ? attachmentNames.join(", ") : "None")}</td></tr>
    </table>
    <hr />
    <p style="white-space: pre-wrap; font-family: sans-serif; font-size: 14px;">${escapeHtml(cleanMessage)}</p>
  `;

  try {
    await transporter.sendMail({
      from: fromAddress,
      to: supportTeamEmail,
      replyTo: cleanEmail,
      subject: `[${shop}] [${cleanCategory}] ${cleanSubject}`,
      text: textBody,
      html: htmlBody,
      attachments: resolvedAttachments,
    });
  } catch (err) {
    throw new Error(`Failed to send support email: ${err.message}`);
  }

  return {
    sent: true,
    submittedAt,
  };
}

export function __resetSupportRateLimitForTests() {
  recentSubmissionsByShop.clear();
}
