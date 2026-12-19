import { authenticate } from "../shopify.server";
import { resolvePublishedForStorefront } from "../services/optionSetService.server";

export const loader = async ({ request }) => {
  const { session } = await authenticate.public.appProxy(request);
  const url = new URL(request.url);
  const shop = session?.shop || url.searchParams.get("shop");

  if (!shop) {
    return Response.json({ ok: false, error: "Unauthorized shop context" }, { status: 401 });
  }

  const productId = url.searchParams.get("productId") || "";
  const collectionsParam = url.searchParams.get("collectionIds") || "";
  const collectionIds = collectionsParam
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  try {
    const result = await resolvePublishedForStorefront(shop, productId, collectionIds);
    return Response.json(
      {
        ok: true,
        enabled: result.enabled,
        optionSets: result.optionSets,
        cartSettings: {
          showCustomizationProperties: result.settings?.cart?.showCustomizationProperties !== false,
          propertyPrefix: result.settings?.cart?.propertyPrefix || "",
          priceDisplayMode: result.settings?.cart?.priceDisplayMode || "estimate_with_note",
          addonVariantId: result.settings?.cart?.addonVariantId || "",
          addonVariantTitle: result.settings?.cart?.addonVariantTitle || "Customization Add-On",
        },
        generalSettings: {
          defaultLanguage: result.settings?.general?.defaultLanguage || "en",
          defaultCurrencyDisplay: result.settings?.general?.defaultCurrencyDisplay || "symbol",
        },
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (err) {
    return Response.json({ ok: false, error: err.message }, { status: 500 });
  }
};
