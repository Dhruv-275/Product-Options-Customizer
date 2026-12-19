import mongoose from "mongoose";
import { DEFAULT_STORE_SETTINGS } from "../constants/defaults.js";

const storeSettingsSchema = new mongoose.Schema(
  {
    shop: { type: String, required: true, unique: true, index: true },
    general: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({ ...DEFAULT_STORE_SETTINGS.general }),
    },
    storefront: {
      type: mongoose.Schema.Types.Mixed,
      default: () => JSON.parse(JSON.stringify(DEFAULT_STORE_SETTINGS.storefront)),
    },
    cart: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({ ...DEFAULT_STORE_SETTINGS.cart }),
    },
    advanced: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({ ...DEFAULT_STORE_SETTINGS.advanced }),
    },
    privacy: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({ ...DEFAULT_STORE_SETTINGS.privacy }),
    },
  },
  { timestamps: true },
);

const storeSettingsModel =
  mongoose.models?.storesettings || mongoose.model("storesettings", storeSettingsSchema);
export default storeSettingsModel;
