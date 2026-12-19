import { normalizeShopifyId } from "./sanitize.js";

/**
 * Assignment Precedence Rules (highest to lowest):
 * 1. Explicit Product Exclusion (`excludedProducts`): always excludes the option set for that product.
 * 2. Explicit Product Assignment (`productAssignments`): matches the product and overrides collection exclusions.
 * 3. Collection Exclusion (`excludedCollections`): excludes the option set if any of the product's collections is excluded.
 * 4. Collection Assignment (`collectionAssignments`): dynamically matches any product belonging to an assigned collection.
 * 5. All-Products Assignment (`assignmentMode === "all"`): matches all remaining non-excluded products.
 *
 * Matching option sets are deduplicated by optionSet ID and sorted by `priority` ascending (lower number = higher priority),
 * then `updatedAt` descending.
 */
export function doesOptionSetMatchProduct(optionSet, productId, productCollectionIds = []) {
  if (!optionSet) return { matched: false, reason: "missing_option_set" };

  const targetPid = normalizeShopifyId(productId);
  if (!targetPid) return { matched: false, reason: "missing_product_id" };

  const targetCollections = new Set(
    (Array.isArray(productCollectionIds) ? productCollectionIds : [])
      .map(normalizeShopifyId)
      .filter(Boolean),
  );

  const excludedProducts = new Set(
    (optionSet.excludedProducts || []).map((p) => normalizeShopifyId(p.id || p)).filter(Boolean),
  );
  if (excludedProducts.has(targetPid)) {
    return { matched: false, reason: "excluded_product" };
  }

  const assignedProducts = new Set(
    (optionSet.productAssignments || []).map((p) => normalizeShopifyId(p.id || p)).filter(Boolean),
  );
  if (assignedProducts.has(targetPid)) {
    return { matched: true, reason: "explicit_product", precedence: 2 };
  }

  const excludedCollections = (optionSet.excludedCollections || [])
    .map((c) => normalizeShopifyId(c.id || c))
    .filter(Boolean);
  if (excludedCollections.some((cid) => targetCollections.has(cid))) {
    return { matched: false, reason: "excluded_collection" };
  }

  const assignedCollections = (optionSet.collectionAssignments || [])
    .map((c) => normalizeShopifyId(c.id || c))
    .filter(Boolean);
  if (assignedCollections.some((cid) => targetCollections.has(cid))) {
    return { matched: true, reason: "collection", precedence: 4 };
  }

  if (optionSet.assignmentMode === "all") {
    return { matched: true, reason: "all_products", precedence: 5 };
  }

  return { matched: false, reason: "not_assigned" };
}

/**
 * Resolves, deduplicates, and sorts applicable option sets for a given product and its collections.
 */
export function resolveOptionSetsForProduct(optionSets = [], productId, productCollectionIds = []) {
  const seen = new Set();
  const matches = [];

  for (const os of optionSets) {
    const osId = String(os._id || os.id || "");
    if (!osId || seen.has(osId)) continue;
    const res = doesOptionSetMatchProduct(os, productId, productCollectionIds);
    if (res.matched) {
      seen.add(osId);
      matches.push({ optionSet: os, matchReason: res.reason, precedence: res.precedence });
    }
  }

  matches.sort((a, b) => {
    const pa = Number.isFinite(Number(a.optionSet.priority)) ? Number(a.optionSet.priority) : 100;
    const pb = Number.isFinite(Number(b.optionSet.priority)) ? Number(b.optionSet.priority) : 100;
    if (pa !== pb) return pa - pb;
    if (a.precedence !== b.precedence) return a.precedence - b.precedence;
    const ta = new Date(a.optionSet.updatedAt || 0).getTime();
    const tb = new Date(b.optionSet.updatedAt || 0).getTime();
    return tb - ta;
  });

  return matches.map((m) => m.optionSet);
}
