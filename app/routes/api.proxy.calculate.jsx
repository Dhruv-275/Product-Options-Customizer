import { authenticate } from "../shopify.server";
import { resolvePublishedForStorefront } from "../services/optionSetService.server";
import { calculateOptionSetPrice } from "../utils/pricing.js";
import { validateOptionSetSubmission } from "../utils/validation.js";

/**
 * Authoritative server-side customization validator & price calculator for storefront submissions.
 */
export const action = async ({ request }) => {
  const { session } = await authenticate.public.appProxy(request);
  const url = new URL(request.url);
  const shop = session?.shop || url.searchParams.get("shop");

  if (!shop) {
    return Response.json({ ok: false, error: "Unauthorized shop context" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const productId = String(body.productId || "");
    const collectionIds = Array.isArray(body.collectionIds) ? body.collectionIds : [];
    const baseProductPrice = Math.max(0, Number(body.baseProductPrice) || 0);
    const quantity = Math.max(1, Number(body.quantity) || 1);
    const submissions = body.submissions && typeof body.submissions === "object" ? body.submissions : {};

    const resolved = await resolvePublishedForStorefront(shop, productId, collectionIds);
    if (!resolved.enabled) {
      return Response.json({ ok: false, error: "Storefront customization is disabled." }, { status: 403 });
    }

    const validationErrors = {};
    const breakdowns = [];
    let totalAddOnPerUnit = 0;
    const addonItems = [];
    const cartSettings = resolved.settings?.cart || {};

    for (const optionSet of resolved.optionSets) {
      const osId = String(optionSet.id || optionSet._id);
      const values = submissions[osId] || {};
      const valResult = validateOptionSetSubmission(optionSet, values);
      if (!valResult.valid) {
        validationErrors[osId] = valResult.errors;
        continue;
      }

      const calc = calculateOptionSetPrice({
        optionSet,
        values,
        baseProductPrice,
        productQuantity: quantity,
      });

      totalAddOnPerUnit += calc.addOnPerUnit;
      breakdowns.push({
        optionSetId: osId,
        optionSetName: optionSet.name,
        ...calc,
      });

      // Resolve any product_selector linked Shopify variants
      for (const field of optionSet.fields || []) {
        if (field.type !== "product_selector") continue;
        const selected = values[field.fieldKey || field.id];
        const selectedList = Array.isArray(selected) ? selected : selected ? [selected] : [];
        for (const val of selectedList) {
          const opt = (field.options || []).find((o) => o.value === val || o.label === val);
          if (opt?.shopifyVariantId) {
            const numericId = String(opt.shopifyVariantId).replace(/^gid:\/\/shopify\/ProductVariant\//, "");
            addonItems.push({
              variantId: numericId,
              quantity,
              label: opt.label,
            });
          }
        }
      }

      // If option set or store uses a linked $1 unit add-on variant, compute unit quantity server-side
      const linkedVariantId =
        optionSet.calculationSettings?.pricingMode === "linked_variant"
          ? optionSet.calculationSettings?.linkedAddonVariantId || cartSettings.addonVariantId
          : cartSettings.priceDisplayMode === "linked_variant"
            ? cartSettings.addonVariantId
            : "";

      if (linkedVariantId && calc.addOnPerUnit > 0) {
        const unitPrice = Math.max(0.01, Number(optionSet.calculationSettings?.linkedAddonUnitPrice || 1));
        const unitsNeeded = Math.round((calc.addOnPerUnit * quantity) / unitPrice);
        if (unitsNeeded > 0) {
          const numericId = String(linkedVariantId).replace(/^gid:\/\/shopify\/ProductVariant\//, "");
          addonItems.push({
            variantId: numericId,
            quantity: unitsNeeded,
            label: `${optionSet.name} add-on`,
          });
        }
      }
    }

    if (Object.keys(validationErrors).length > 0) {
      return Response.json({ ok: false, valid: false, validationErrors }, { status: 422 });
    }

    return Response.json({
      ok: true,
      valid: true,
      addOnPerUnit: Number(totalAddOnPerUnit.toFixed(2)),
      addOnTotal: Number((totalAddOnPerUnit * quantity).toFixed(2)),
      breakdowns,
      addonItems,
      pricingAppliedInCart: addonItems.length > 0,
    });
  } catch (err) {
    return Response.json({ ok: false, error: err.message }, { status: 400 });
  }
};
