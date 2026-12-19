import { Buffer } from "node:buffer";
import { authenticate } from "../shopify.server";
import { getEnvConfig } from "../config.server";
import { saveUploadedFile } from "../services/uploadService.server";
import { resolvePublishedForStorefront } from "../services/optionSetService.server";

export const action = async ({ request }) => {
  const { session } = await authenticate.public.appProxy(request);
  const url = new URL(request.url);
  const shop = session?.shop || url.searchParams.get("shop");

  if (!shop) {
    return Response.json({ ok: false, error: "Unauthorized shop context" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || typeof file === "string") {
      return Response.json({ ok: false, error: "No file uploaded." }, { status: 400 });
    }

    const optionSetId = String(formData.get("optionSetId") || "");
    const fieldId = String(formData.get("fieldId") || "");
    const productId = String(formData.get("productId") || "");

    // Look up field configuration server-side rather than trusting client limits
    let allowedTypes = ["image/png", "image/jpeg", "image/webp", "application/pdf"];
    let maxFileSizeMb = getEnvConfig().defaultUploadMaxSizeMb;

    if (optionSetId) {
      const resolved = await resolvePublishedForStorefront(shop, productId, []);
      const os = resolved.optionSets.find((o) => String(o.id || o._id) === optionSetId);
      const field = os?.fields?.find((f) => f.id === fieldId || f.fieldKey === fieldId);
      if (field) {
        if (Array.isArray(field.acceptedTypes) && field.acceptedTypes.length > 0) {
          allowedTypes = field.acceptedTypes;
        }
        if (field.maxFileSizeMb) {
          maxFileSizeMb = Number(field.maxFileSizeMb);
        }
      }
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const saved = await saveUploadedFile({
      shop,
      optionSetId,
      fieldId,
      fileName: file.name || "customer-upload",
      mimeType: file.type || "application/octet-stream",
      buffer,
      allowedTypes,
      maxFileSizeMb,
    });

    return Response.json({ ok: true, file: saved });
  } catch (err) {
    return Response.json(
      { ok: false, error: err.message },
      { status: err.statusCode || 400 },
    );
  }
};
