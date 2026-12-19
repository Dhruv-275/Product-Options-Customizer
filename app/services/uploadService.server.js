import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import uploadModel from "../model/uploadModel.js";
import { getEnvConfig } from "../config.server.js";
import { sanitizeFilename } from "../utils/sanitize.js";
import { validateUploadMetadata, verifyFileMagicBytes } from "../utils/validation.js";
import { createSignedFileToken, verifySignedFileToken } from "./proxyAuth.server.js";

function getShopStorageDir(shop) {
  const { uploadStorageDir } = getEnvConfig();
  const slug = String(shop || "unknown")
    .toLowerCase()
    .replace(/[^a-z0-9.-]/g, "_");
  return path.join(uploadStorageDir, slug);
}

/**
 * Validates, deduplicates, and persists an uploaded file securely on disk (outside public/),
 * storing only metadata and cryptographic references in MongoDB.
 */
export async function saveUploadedFile({
  shop,
  optionSetId = "",
  fieldId = "",
  fileName,
  mimeType,
  buffer,
  allowedTypes,
  maxFileSizeMb = getEnvConfig().defaultUploadMaxSizeMb,
}) {
  if (!shop) throw new Error("Shop is required for file upload.");
  const safeName = sanitizeFilename(fileName);
  const metaCheck = validateUploadMetadata({
    fileName: safeName,
    mimeType,
    fileSize: buffer?.length || 0,
    allowedTypes,
    maxFileSizeMb,
  });

  if (!metaCheck.valid) {
    const err = new Error(metaCheck.errors.join(" "));
    err.statusCode = 400;
    throw err;
  }

  if (!verifyFileMagicBytes(buffer, mimeType)) {
    const err = new Error(
      `File content signature does not match declared MIME type "${mimeType}".`,
    );
    err.statusCode = 400;
    throw err;
  }

  const checksumSha256 = crypto.createHash("sha256").update(buffer).digest("hex");

  // Deduplicate identical active file uploads within the same shop
  const existing = await uploadModel
    .findOne({ shop, checksumSha256, status: "active" })
    .lean();

  if (existing) {
    const id = String(existing._id);
    const token = createSignedFileToken(id, shop);
    return {
      id,
      originalName: existing.originalName,
      mimeType: existing.mimeType,
      fileSize: existing.fileSize,
      deduplicated: true,
      accessUrl: `/api/uploads/${id}?shop=${encodeURIComponent(shop)}&token=${token}`,
    };
  }

  const storageKey = `${Date.now()}-${crypto.randomUUID()}.${metaCheck.extension}`;
  const shopDir = getShopStorageDir(shop);
  await fs.mkdir(shopDir, { recursive: true });
  const targetPath = path.join(shopDir, storageKey);
  await fs.writeFile(targetPath, buffer);

  const tokenHash = crypto.createHash("sha256").update(storageKey).digest("hex");
  const doc = await uploadModel.create({
    shop,
    optionSetId: String(optionSetId || ""),
    fieldId: String(fieldId || ""),
    storageKey,
    originalName: safeName,
    mimeType,
    extension: metaCheck.extension,
    fileSize: buffer.length,
    checksumSha256,
    accessTokenHash: tokenHash,
    status: "active",
  });

  const id = String(doc._id);
  const token = createSignedFileToken(id, shop);

  return {
    id,
    originalName: doc.originalName,
    mimeType: doc.mimeType,
    fileSize: doc.fileSize,
    deduplicated: false,
    accessUrl: `/api/uploads/${id}?shop=${encodeURIComponent(shop)}&token=${token}`,
  };
}

export async function getAuthorizedUploadStream({ uploadId, shop, token, isAuthenticatedAdmin = false }) {
  const doc = await uploadModel.findOne({ _id: uploadId, shop, status: "active" }).lean();
  if (!doc) return null;

  if (!isAuthenticatedAdmin && !verifySignedFileToken(String(doc._id), shop, token)) {
    const err = new Error("Unauthorized file access.");
    err.statusCode = 403;
    throw err;
  }

  const filePath = path.join(getShopStorageDir(shop), doc.storageKey);
  try {
    const data = await fs.readFile(filePath);
    return { doc, data };
  } catch {
    return null;
  }
}

export async function deleteUploadedFile(uploadId, shop) {
  const doc = await uploadModel.findOne({ _id: uploadId, shop, status: "active" });
  if (!doc) return false;
  doc.status = "deleted";
  await doc.save();

  const filePath = path.join(getShopStorageDir(shop), doc.storageKey);
  try {
    await fs.unlink(filePath);
  } catch {
    // File may already be cleaned up on disk
  }
  return true;
}
