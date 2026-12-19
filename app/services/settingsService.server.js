import storeSettingsModel from "../model/storeSettingsModel.js";
import merchantInfoModel from "../model/merchantInfoModel.js";
import optionSetModel from "../model/optionSetModel.js";
import { DEFAULT_STORE_SETTINGS } from "../constants/defaults.js";
import { syncShopStorefrontConfig } from "./optionSetService.server.js";

export async function getStoreSettings(shop) {
  const [settingsDoc, merchantDoc] = await Promise.all([
    storeSettingsModel.findOne({ shop }).lean(),
    merchantInfoModel.findOne({ shop }).lean(),
  ]);

  const settings = settingsDoc
    ? {
        general: { ...DEFAULT_STORE_SETTINGS.general, ...(settingsDoc.general || {}) },
        storefront: { ...DEFAULT_STORE_SETTINGS.storefront, ...(settingsDoc.storefront || {}) },
        cart: { ...DEFAULT_STORE_SETTINGS.cart, ...(settingsDoc.cart || {}) },
        advanced: { ...DEFAULT_STORE_SETTINGS.advanced, ...(settingsDoc.advanced || {}) },
        privacy: { ...DEFAULT_STORE_SETTINGS.privacy, ...(settingsDoc.privacy || {}) },
      }
    : JSON.parse(JSON.stringify(DEFAULT_STORE_SETTINGS));

  if (!settingsDoc && merchantDoc?.ianaTimezone) {
    settings.general.timezone = merchantDoc.ianaTimezone;
  }

  return {
    settings,
    merchant: merchantDoc || { shop },
  };
}

export async function updateStoreSettings(shop, payload = {}, admin = null) {
  const existing = await storeSettingsModel.findOne({ shop });
  const base = existing ? existing.toObject() : JSON.parse(JSON.stringify(DEFAULT_STORE_SETTINGS));

  const next = {
    general: { ...DEFAULT_STORE_SETTINGS.general, ...(base.general || {}), ...(payload.general || {}) },
    storefront: { ...DEFAULT_STORE_SETTINGS.storefront, ...(base.storefront || {}), ...(payload.storefront || {}) },
    cart: { ...DEFAULT_STORE_SETTINGS.cart, ...(base.cart || {}), ...(payload.cart || {}) },
    advanced: { ...DEFAULT_STORE_SETTINGS.advanced, ...(base.advanced || {}), ...(payload.advanced || {}) },
    privacy: { ...DEFAULT_STORE_SETTINGS.privacy, ...(base.privacy || {}), ...(payload.privacy || {}) },
  };

  next.advanced.dataRetentionDays = Math.max(7, Math.min(3650, Number(next.advanced.dataRetentionDays) || 365));
  next.advanced.cacheTtlSeconds = Math.max(0, Math.min(3600, Number(next.advanced.cacheTtlSeconds) || 60));
  next.privacy.retainCustomerUploadsDays = Math.max(7, Math.min(3650, Number(next.privacy.retainCustomerUploadsDays) || 90));

  const updated = await storeSettingsModel.findOneAndUpdate(
    { shop },
    { $set: next },
    { upsert: true, new: true },
  ).lean();

  if (admin) {
    await syncShopStorefrontConfig(shop, admin);
  }

  return updated;
}

export async function exportStoreConfiguration(shop) {
  const [settingsData, optionSets] = await Promise.all([
    getStoreSettings(shop),
    optionSetModel.find({ shop }).lean(),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    schemaVersion: 1,
    shop,
    settings: settingsData.settings,
    optionSets: optionSets.map((os) => ({
      name: os.name,
      description: os.description,
      priority: os.priority,
      fields: os.fields,
      groups: os.groups,
      assignmentMode: os.assignmentMode,
      productAssignments: os.productAssignments,
      collectionAssignments: os.collectionAssignments,
      excludedProducts: os.excludedProducts,
      excludedCollections: os.excludedCollections,
      designSettings: os.designSettings,
      personalizationSettings: os.personalizationSettings,
      calculationSettings: os.calculationSettings,
      translations: os.translations,
    })),
  };
}
