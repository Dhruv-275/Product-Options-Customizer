import { Buffer } from "node:buffer";
import { authenticate } from "../shopify.server";
import { getEnvConfig } from "../config.server";
import { saveUploadedFile } from "../services/uploadService.server";

export const action = async ({ request }) => {
  const { session } = await authenticate.admin(request);
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || typeof file === "string") {
      return Response.json({ ok: false, error: "No file provided." }, { status: 400 });
    }

    const optionSetId = String(formData.get("optionSetId") || "");
    const fieldId = String(formData.get("fieldId") || "");
    const maxFileSizeMb = Number(
      formData.get("maxFileSizeMb") || getEnvConfig().defaultUploadMaxSizeMb,
    );
    const allowedTypesRaw = String(formData.get("allowedTypes") || "");
    const allowedTypes = allowedTypesRaw
      ? allowedTypesRaw.split(",").map((s) => s.trim()).filter(Boolean)
      : ["image/png", "image/jpeg", "image/webp", "image/gif", "application/pdf"];

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const uploaded = await saveUploadedFile({
      shop: session.shop,
      optionSetId,
      fieldId,
      fileName: file.name || "upload",
      mimeType: file.type || "application/octet-stream",
      buffer,
      allowedTypes,
      maxFileSizeMb,
    });

    return Response.json({ ok: true, file: uploaded });
  } catch (err) {
    return Response.json(
      { ok: false, error: err.message },
      { status: err.statusCode || 400 },
    );
  }
};
