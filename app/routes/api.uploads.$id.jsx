import { authenticate } from "../shopify.server";
import { deleteUploadedFile, getAuthorizedUploadStream } from "../services/uploadService.server";

export const loader = async ({ request, params }) => {
  const url = new URL(request.url);
  const token = url.searchParams.get("token") || "";
  let shop = url.searchParams.get("shop") || "";
  let isAuthenticatedAdmin = false;

  if (!token) {
    const { session } = await authenticate.admin(request);
    shop = session.shop;
    isAuthenticatedAdmin = true;
  }

  try {
    const result = await getAuthorizedUploadStream({
      uploadId: params.id,
      shop,
      token,
      isAuthenticatedAdmin,
    });
    if (!result) {
      return new Response("File not found", { status: 404 });
    }
    return new Response(result.data, {
      status: 200,
      headers: {
        "Content-Type": result.doc.mimeType,
        "Content-Disposition": `inline; filename="${encodeURIComponent(result.doc.originalName)}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (err) {
    return new Response(err.message || "Forbidden", {
      status: err.statusCode || 403,
    });
  }
};

export const action = async ({ request, params }) => {
  if (request.method !== "DELETE") {
    return Response.json({ ok: false, error: "Method not allowed" }, { status: 405 });
  }
  const { session } = await authenticate.admin(request);
  const deleted = await deleteUploadedFile(params.id, session.shop);
  return Response.json({ ok: deleted });
};
