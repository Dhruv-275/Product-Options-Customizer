import optionSetModel from "../model/optionSetModel.js";
import storeSettingsModel from "../model/storeSettingsModel.js";
import {
  DEFAULT_CALCULATION_SETTINGS,
  DEFAULT_DESIGN_SETTINGS,
  DEFAULT_PERSONALIZATION_SETTINGS,
  DEFAULT_TRANSLATIONS,
} from "../constants/defaults.js";
import { sanitizeHtml, validateCustomCss } from "../utils/sanitize.js";
import { validateOptionSetForPublish } from "../utils/validation.js";
import { resolveOptionSetsForProduct } from "../utils/assignments.js";
import { getTemplateBySlug } from "./templateService.server.js";
import { syncPublishedPayloadToShopMetafield } from "./shopifyGraphql.server.js";

function sanitizeOptionSetPayload(payload = {}) {
  const fields = Array.isArray(payload.fields)
    ? payload.fields.map((field, index) => {
        const clean = { ...field, sortOrder: index };
        if (clean.type === "html" && typeof clean.htmlContent === "string") {
          clean.htmlContent = sanitizeHtml(clean.htmlContent);
        }
        return clean;
      })
    : undefined;

  let designSettings = payload.designSettings;
  if (designSettings?.display?.customCss) {
    const cssRes = validateCustomCss(designSettings.display.customCss);
    designSettings = {
      ...designSettings,
      display: {
        ...designSettings.display,
        customCss: cssRes.valid ? cssRes.sanitized : "",
      },
    };
  }

  return {
    ...(payload.name !== undefined ? { name: String(payload.name).trim() } : {}),
    ...(payload.description !== undefined ? { description: String(payload.description).trim() } : {}),
    ...(payload.priority !== undefined ? { priority: Math.max(0, Math.min(9999, Number(payload.priority) || 100)) } : {}),
    ...(fields !== undefined ? { fields } : {}),
    ...(payload.groups !== undefined ? { groups: Array.isArray(payload.groups) ? payload.groups : [] } : {}),
    ...(payload.assignmentMode !== undefined ? { assignmentMode: payload.assignmentMode === "all" ? "all" : "specific" } : {}),
    ...(payload.productAssignments !== undefined ? { productAssignments: payload.productAssignments } : {}),
    ...(payload.collectionAssignments !== undefined ? { collectionAssignments: payload.collectionAssignments } : {}),
    ...(payload.excludedProducts !== undefined ? { excludedProducts: payload.excludedProducts } : {}),
    ...(payload.excludedCollections !== undefined ? { excludedCollections: payload.excludedCollections } : {}),
    ...(designSettings !== undefined ? { designSettings } : {}),
    ...(payload.personalizationSettings !== undefined ? { personalizationSettings: payload.personalizationSettings } : {}),
    ...(payload.calculationSettings !== undefined ? { calculationSettings: payload.calculationSettings } : {}),
    ...(payload.translations !== undefined ? { translations: payload.translations } : {}),
  };
}

function buildSnapshot(doc) {
  return {
    id: String(doc._id),
    name: doc.name,
    description: doc.description || "",
    priority: doc.priority ?? 100,
    fields: JSON.parse(JSON.stringify(doc.fields || [])),
    groups: JSON.parse(JSON.stringify(doc.groups || [])),
    assignmentMode: doc.assignmentMode || "specific",
    productAssignments: JSON.parse(JSON.stringify(doc.productAssignments || [])),
    collectionAssignments: JSON.parse(JSON.stringify(doc.collectionAssignments || [])),
    excludedProducts: JSON.parse(JSON.stringify(doc.excludedProducts || [])),
    excludedCollections: JSON.parse(JSON.stringify(doc.excludedCollections || [])),
    designSettings: JSON.parse(JSON.stringify(doc.designSettings || DEFAULT_DESIGN_SETTINGS)),
    personalizationSettings: JSON.parse(JSON.stringify(doc.personalizationSettings || DEFAULT_PERSONALIZATION_SETTINGS)),
    calculationSettings: JSON.parse(JSON.stringify(doc.calculationSettings || DEFAULT_CALCULATION_SETTINGS)),
    translations: JSON.parse(JSON.stringify(doc.translations || DEFAULT_TRANSLATIONS)),
    publishedVersion: doc.publishedVersion || 1,
    publishedAt: new Date().toISOString(),
  };
}

export async function listOptionSets(
  shop,
  {
    search = "",
    filter = "all", // all | active | draft | disabled | product_assigned | collection_assigned
    sort = "updated_desc", // updated_desc | updated_asc | name_asc | priority_asc | created_desc
    page = 1,
    pageSize = 20,
  } = {},
) {
  const query = { shop };

  if (filter === "active" || filter === "draft" || filter === "disabled") {
    query.status = filter;
  } else if (filter === "product_assigned") {
    query.$or = [
      { "productAssignments.0": { $exists: true } },
      { assignmentMode: "all" },
    ];
  } else if (filter === "collection_assigned") {
    query["collectionAssignments.0"] = { $exists: true };
  }

  if (search && search.trim()) {
    const regex = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const searchCond = [{ name: regex }, { description: regex }];
    if (query.$or) {
      query.$and = [{ $or: query.$or }, { $or: searchCond }];
      delete query.$or;
    } else {
      query.$or = searchCond;
    }
  }

  const sortMap = {
    updated_desc: { updatedAt: -1 },
    updated_asc: { updatedAt: 1 },
    created_desc: { createdAt: -1 },
    name_asc: { name: 1 },
    priority_asc: { priority: 1, updatedAt: -1 },
  };
  const sortStage = sortMap[sort] || sortMap.updated_desc;

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(pageSize) || 20));
  const skip = (safePage - 1) * safeLimit;

  const [items, total, countsAgg] = await Promise.all([
    optionSetModel.find(query).sort(sortStage).skip(skip).limit(safeLimit).lean(),
    optionSetModel.countDocuments(query),
    optionSetModel.aggregate([
      { $match: { shop } },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const counts = { all: 0, active: 0, draft: 0, disabled: 0 };
  for (const row of countsAgg) {
    if (row._id in counts) counts[row._id] = row.count;
    counts.all += row.count;
  }

  return {
    items: items.map((doc) => ({
      ...doc,
      id: String(doc._id),
      fieldsCount: doc.fields?.length || 0,
      assignedProductsCount: doc.productAssignments?.length || 0,
      assignedCollectionsCount: doc.collectionAssignments?.length || 0,
    })),
    total,
    page: safePage,
    pageSize: safeLimit,
    totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    counts,
  };
}

export async function getOptionSetById(shop, id) {
  if (!id) return null;
  const doc = await optionSetModel.findOne({ _id: id, shop }).lean();
  if (!doc) return null;
  return { ...doc, id: String(doc._id) };
}

async function generateUniqueName(shop, desiredName) {
  const base = String(desiredName || "Untitled Option Set").trim() || "Untitled Option Set";
  const existing = await optionSetModel.findOne({ shop, name: base }).lean();
  if (!existing) return base;
  let idx = 2;
  while (idx < 100) {
    const candidate = `${base} (${idx})`;
    const clash = await optionSetModel.findOne({ shop, name: candidate }).lean();
    if (!clash) return candidate;
    idx++;
  }
  return `${base} (${Date.now()})`;
}

export async function createOptionSet(shop, payload = {}) {
  const name = await generateUniqueName(shop, payload.name || "New Option Set");
  const clean = sanitizeOptionSetPayload({ ...payload, name });
  const doc = await optionSetModel.create({
    shop,
    status: "draft",
    draftVersion: 1,
    publishedVersion: 0,
    ...clean,
  });
  return { ...doc.toObject(), id: String(doc._id) };
}

export async function createOptionSetFromTemplate(shop, templateSlug, customName) {
  const template = await getTemplateBySlug(templateSlug);
  if (!template) {
    throw new Error(`Template "${templateSlug}" was not found.`);
  }
  const name = await generateUniqueName(shop, customName || template.name);
  const doc = await optionSetModel.create({
    shop,
    name,
    description: template.description || "",
    status: "draft",
    templateSlug: template.slug,
    fields: JSON.parse(JSON.stringify(template.fieldConfiguration || [])),
    groups: JSON.parse(JSON.stringify(template.groupConfiguration || [])),
    designSettings: JSON.parse(JSON.stringify(template.designConfiguration || DEFAULT_DESIGN_SETTINGS)),
    personalizationSettings: JSON.parse(
      JSON.stringify(template.personalizationConfiguration || DEFAULT_PERSONALIZATION_SETTINGS),
    ),
    calculationSettings: JSON.parse(
      JSON.stringify(template.defaultPricingConfiguration || DEFAULT_CALCULATION_SETTINGS),
    ),
    translations: JSON.parse(
      JSON.stringify(template.translationsConfiguration || DEFAULT_TRANSLATIONS),
    ),
    draftVersion: 1,
    publishedVersion: 0,
  });
  return { ...doc.toObject(), id: String(doc._id) };
}

export async function updateOptionSet(shop, id, payload = {}) {
  const existing = await optionSetModel.findOne({ _id: id, shop });
  if (!existing) {
    throw new Error("Option set not found.");
  }

  const clean = sanitizeOptionSetPayload(payload);
  if (clean.name && clean.name !== existing.name) {
    const dup = await optionSetModel.findOne({
      shop,
      name: clean.name,
      _id: { $ne: existing._id },
    });
    if (dup) {
      throw new Error(`An option set named "${clean.name}" already exists.`);
    }
  }

  Object.assign(existing, clean);
  existing.draftVersion = (existing.draftVersion || 1) + 1;
  await existing.save();

  return { ...existing.toObject(), id: String(existing._id) };
}

export async function duplicateOptionSet(shop, id) {
  const existing = await optionSetModel.findOne({ _id: id, shop }).lean();
  if (!existing) {
    throw new Error("Option set not found.");
  }
  const name = await generateUniqueName(shop, `${existing.name} (Copy)`);
  const copy = await optionSetModel.create({
    shop,
    name,
    description: existing.description,
    status: "draft",
    priority: existing.priority,
    templateSlug: existing.templateSlug,
    fields: JSON.parse(JSON.stringify(existing.fields || [])),
    groups: JSON.parse(JSON.stringify(existing.groups || [])),
    assignmentMode: existing.assignmentMode,
    productAssignments: JSON.parse(JSON.stringify(existing.productAssignments || [])),
    collectionAssignments: JSON.parse(JSON.stringify(existing.collectionAssignments || [])),
    excludedProducts: JSON.parse(JSON.stringify(existing.excludedProducts || [])),
    excludedCollections: JSON.parse(JSON.stringify(existing.excludedCollections || [])),
    designSettings: JSON.parse(JSON.stringify(existing.designSettings || DEFAULT_DESIGN_SETTINGS)),
    personalizationSettings: JSON.parse(
      JSON.stringify(existing.personalizationSettings || DEFAULT_PERSONALIZATION_SETTINGS),
    ),
    calculationSettings: JSON.parse(
      JSON.stringify(existing.calculationSettings || DEFAULT_CALCULATION_SETTINGS),
    ),
    translations: JSON.parse(JSON.stringify(existing.translations || DEFAULT_TRANSLATIONS)),
    draftVersion: 1,
    publishedVersion: 0,
    publishedSnapshot: null,
  });
  return { ...copy.toObject(), id: String(copy._id) };
}

export async function publishOptionSet(shop, id, admin = null) {
  const doc = await optionSetModel.findOne({ _id: id, shop });
  if (!doc) {
    throw new Error("Option set not found.");
  }

  const validation = validateOptionSetForPublish(doc.toObject());
  if (!validation.valid) {
    const err = new Error(validation.errors[0] || "Option set failed publish validation.");
    err.validationErrors = validation.errors;
    throw err;
  }

  if (doc.publishedSnapshot) {
    const history = Array.isArray(doc.versionHistory) ? doc.versionHistory : [];
    history.unshift({
      version: doc.publishedVersion,
      publishedAt: doc.publishedAt,
      snapshot: doc.publishedSnapshot,
    });
    doc.versionHistory = history.slice(0, 10);
  }

  doc.publishedVersion = (doc.publishedVersion || 0) + 1;
  doc.publishedAt = new Date();
  doc.status = "active";
  doc.publishedSnapshot = buildSnapshot(doc.toObject());
  doc.lastSyncedAt = new Date();
  await doc.save();

  let syncResult = { synced: false };
  if (admin) {
    syncResult = await syncShopStorefrontConfig(shop, admin);
  }

  return {
    optionSet: { ...doc.toObject(), id: String(doc._id) },
    syncResult,
  };
}

export async function rollbackOptionSet(shop, id, targetVersion, admin = null) {
  const doc = await optionSetModel.findOne({ _id: id, shop });
  if (!doc) throw new Error("Option set not found.");
  const historyEntry = (doc.versionHistory || []).find(
    (h) => Number(h.version) === Number(targetVersion),
  );
  if (!historyEntry?.snapshot) {
    throw new Error(`Published version v${targetVersion} not found in history.`);
  }

  const snap = historyEntry.snapshot;
  doc.name = snap.name;
  doc.description = snap.description || "";
  doc.priority = snap.priority ?? 100;
  doc.fields = snap.fields || [];
  doc.groups = snap.groups || [];
  doc.assignmentMode = snap.assignmentMode || "specific";
  doc.productAssignments = snap.productAssignments || [];
  doc.collectionAssignments = snap.collectionAssignments || [];
  doc.excludedProducts = snap.excludedProducts || [];
  doc.excludedCollections = snap.excludedCollections || [];
  doc.designSettings = snap.designSettings || DEFAULT_DESIGN_SETTINGS;
  doc.personalizationSettings = snap.personalizationSettings || DEFAULT_PERSONALIZATION_SETTINGS;
  doc.calculationSettings = snap.calculationSettings || DEFAULT_CALCULATION_SETTINGS;
  doc.translations = snap.translations || DEFAULT_TRANSLATIONS;
  doc.publishedVersion = (doc.publishedVersion || 0) + 1;
  doc.publishedAt = new Date();
  doc.publishedSnapshot = buildSnapshot(doc.toObject());
  doc.status = "active";
  await doc.save();

  if (admin) {
    await syncShopStorefrontConfig(shop, admin);
  }
  return { ...doc.toObject(), id: String(doc._id) };
}

export async function updateOptionSetStatus(shop, id, status, admin = null) {
  if (!["active", "draft", "disabled"].includes(status)) {
    throw new Error(`Invalid status "${status}".`);
  }
  if (status === "active") {
    return (await publishOptionSet(shop, id, admin)).optionSet;
  }
  const doc = await optionSetModel.findOneAndUpdate(
    { _id: id, shop },
    { $set: { status } },
    { new: true },
  );
  if (!doc) throw new Error("Option set not found.");
  if (admin) {
    await syncShopStorefrontConfig(shop, admin);
  }
  return { ...doc.toObject(), id: String(doc._id) };
}

export async function bulkOptionSetAction(shop, ids = [], action, admin = null) {
  if (!Array.isArray(ids) || ids.length === 0) {
    throw new Error("No option sets selected.");
  }
  const cleanIds = ids.map(String);

  if (action === "delete") {
    const res = await optionSetModel.deleteMany({ shop, _id: { $in: cleanIds } });
    if (admin) await syncShopStorefrontConfig(shop, admin);
    return { affected: res.deletedCount || 0 };
  }

  if (action === "disable" || action === "draft") {
    const targetStatus = action === "disable" ? "disabled" : "draft";
    const res = await optionSetModel.updateMany(
      { shop, _id: { $in: cleanIds } },
      { $set: { status: targetStatus } },
    );
    if (admin) await syncShopStorefrontConfig(shop, admin);
    return { affected: res.modifiedCount || 0 };
  }

  if (action === "activate") {
    let activated = 0;
    const errors = [];
    for (const id of cleanIds) {
      try {
        await publishOptionSet(shop, id, null);
        activated++;
      } catch (err) {
        errors.push({ id, message: err.message });
      }
    }
    if (admin && activated > 0) {
      await syncShopStorefrontConfig(shop, admin);
    }
    return { affected: activated, errors };
  }

  throw new Error(`Unsupported bulk action "${action}".`);
}

export async function deleteOptionSet(shop, id, admin = null) {
  const deleted = await optionSetModel.findOneAndDelete({ _id: id, shop });
  if (!deleted) throw new Error("Option set not found.");
  if (admin) {
    await syncShopStorefrontConfig(shop, admin);
  }
  return { deleted: true, id: String(id) };
}

export async function getOptionSetSummaryStats(shop) {
  const docs = await optionSetModel
    .find({ shop })
    .select("status productAssignments collectionAssignments fields assignmentMode")
    .lean();

  let active = 0;
  let draft = 0;
  let disabled = 0;
  const uniqueProductIds = new Set();
  const uniqueCollectionIds = new Set();
  let totalFields = 0;
  let hasAllProductsSet = false;

  for (const doc of docs) {
    if (doc.status === "active") active++;
    else if (doc.status === "draft") draft++;
    else if (doc.status === "disabled") disabled++;

    totalFields += doc.fields?.length || 0;
    if (doc.assignmentMode === "all") hasAllProductsSet = true;
    for (const p of doc.productAssignments || []) {
      if (p.id) uniqueProductIds.add(p.id);
    }
    for (const c of doc.collectionAssignments || []) {
      if (c.id) uniqueCollectionIds.add(c.id);
    }
  }

  return {
    totalOptionSets: docs.length,
    activeOptionSets: active,
    draftOptionSets: draft,
    disabledOptionSets: disabled,
    assignedProductsCount: uniqueProductIds.size,
    assignedCollectionsCount: uniqueCollectionIds.size,
    totalFields,
    hasAllProductsSet,
  };
}

/**
 * Builds the storefront-safe published configuration payload for a shop and syncs it to $app metafield.
 */
export async function syncShopStorefrontConfig(shop, admin) {
  const [activeSets, settings] = await Promise.all([
    optionSetModel
      .find({ shop, status: "active", publishedSnapshot: { $ne: null } })
      .sort({ priority: 1, updatedAt: -1 })
      .lean(),
    storeSettingsModel.findOne({ shop }).lean(),
  ]);

  const payload = {
    version: 1,
    updatedAt: new Date().toISOString(),
    storefrontEnabled: settings?.storefront?.enabled !== false,
    cartSettings: settings?.cart || {},
    generalSettings: {
      defaultLanguage: settings?.general?.defaultLanguage || "en",
      defaultCurrencyDisplay: settings?.general?.defaultCurrencyDisplay || "symbol",
    },
    optionSets: activeSets.map((doc) => ({
      ...doc.publishedSnapshot,
      _id: String(doc._id),
      id: String(doc._id),
      updatedAt: doc.updatedAt,
    })),
  };

  return syncPublishedPayloadToShopMetafield(admin, payload);
}

/**
 * Resolves published active option sets for a specific storefront product + its collections.
 */
export async function resolvePublishedForStorefront(shop, productId, collectionIds = []) {
  const [activeSets, settings] = await Promise.all([
    optionSetModel
      .find({ shop, status: "active", publishedSnapshot: { $ne: null } })
      .sort({ priority: 1, updatedAt: -1 })
      .lean(),
    storeSettingsModel.findOne({ shop }).lean(),
  ]);

  if (settings?.storefront?.enabled === false) {
    return { enabled: false, optionSets: [], settings };
  }

  const snapshots = activeSets.map((doc) => ({
    ...doc.publishedSnapshot,
    _id: String(doc._id),
    id: String(doc._id),
    updatedAt: doc.updatedAt,
  }));

  const matched = resolveOptionSetsForProduct(snapshots, productId, collectionIds);
  return {
    enabled: true,
    optionSets: matched,
    settings,
  };
}
