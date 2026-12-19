import { authenticate } from "../shopify.server";
import { getEnvConfig } from "../config.server";
import {
  createLinkedAddonProduct,
  fetchCollections,
  fetchProducts,
  fetchThemesStatus,
} from "../services/shopifyGraphql.server";
import { updateStoreSettings } from "../services/settingsService.server";

export const loader = async ({ request }) => {
  const { admin } = await authenticate.admin(request);
  const url = new URL(request.url);
  const resource = url.searchParams.get("resource") || "products";
  const query = url.searchParams.get("query") || "";
  const after = url.searchParams.get("after") || null;
  const first = Math.min(50, Math.max(1, Number(url.searchParams.get("first") || 20)));

  try {
    if (resource === "collections") {
      const data = await fetchCollections(admin, { query, first, after });
      return Response.json({ ok: true, ...data });
    }
    if (resource === "themes") {
      const data = await fetchThemesStatus(admin);
      return Response.json({ ok: true, ...data });
    }
    const data = await fetchProducts(admin, { query, first, after });
    return Response.json({ ok: true, ...data });
  } catch (err) {
    return Response.json({ ok: false, error: err.message }, { status: 500 });
  }
};

export const action = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const body = await request.json().catch(() => ({}));

  if (body.intent === "create_addon_product") {
    try {
      const { addonProductTitle, addonUnitPrice } = getEnvConfig();
      const created = await createLinkedAddonProduct(admin, {
        title: body.title || addonProductTitle,
        unitPrice: body.unitPrice || addonUnitPrice,
      });
      await updateStoreSettings(
        session.shop,
        {
          cart: {
            addonProductId: created.productId,
            addonVariantId: created.variantId,
            addonVariantTitle: created.title,
            priceDisplayMode: "linked_variant",
          },
        },
        admin,
      );
      return Response.json({ ok: true, addon: created });
    } catch (err) {
      return Response.json({ ok: false, error: err.message }, { status: 400 });
    }
  }

  return Response.json({ ok: false, error: "Unsupported intent" }, { status: 400 });
};
