import mongoose from "mongoose";
import {
  DEFAULT_CALCULATION_SETTINGS,
  DEFAULT_DESIGN_SETTINGS,
  DEFAULT_PERSONALIZATION_SETTINGS,
  DEFAULT_TRANSLATIONS,
} from "../constants/defaults.js";

const resourceRefSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    title: { type: String, default: "" },
    handle: { type: String, default: "" },
    imageUrl: { type: String, default: "" },
    status: { type: String, default: "ACTIVE" },
    productsCount: { type: Number, default: 0 },
  },
  { _id: false },
);

const optionSetSchema = new mongoose.Schema(
  {
    shop: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, default: "", maxlength: 1000 },
    status: {
      type: String,
      enum: ["active", "draft", "disabled"],
      default: "draft",
      index: true,
    },
    priority: { type: Number, default: 100, min: 0, max: 9999 },
    templateSlug: { type: String, default: null },
    fields: { type: [mongoose.Schema.Types.Mixed], default: [] },
    groups: { type: [mongoose.Schema.Types.Mixed], default: [] },
    assignmentMode: {
      type: String,
      enum: ["specific", "all"],
      default: "specific",
    },
    productAssignments: { type: [resourceRefSchema], default: [] },
    collectionAssignments: { type: [resourceRefSchema], default: [] },
    excludedProducts: { type: [resourceRefSchema], default: [] },
    excludedCollections: { type: [resourceRefSchema], default: [] },
    designSettings: {
      type: mongoose.Schema.Types.Mixed,
      default: () => JSON.parse(JSON.stringify(DEFAULT_DESIGN_SETTINGS)),
    },
    personalizationSettings: {
      type: mongoose.Schema.Types.Mixed,
      default: () => JSON.parse(JSON.stringify(DEFAULT_PERSONALIZATION_SETTINGS)),
    },
    calculationSettings: {
      type: mongoose.Schema.Types.Mixed,
      default: () => JSON.parse(JSON.stringify(DEFAULT_CALCULATION_SETTINGS)),
    },
    translations: {
      type: mongoose.Schema.Types.Mixed,
      default: () => JSON.parse(JSON.stringify(DEFAULT_TRANSLATIONS)),
    },
    draftVersion: { type: Number, default: 1 },
    publishedVersion: { type: Number, default: 0 },
    publishedSnapshot: { type: mongoose.Schema.Types.Mixed, default: null },
    versionHistory: { type: [mongoose.Schema.Types.Mixed], default: [] },
    publishedAt: { type: Date, default: null },
    lastSyncedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

optionSetSchema.index({ shop: 1, status: 1, priority: 1 });
optionSetSchema.index({ shop: 1, updatedAt: -1 });
optionSetSchema.index({ shop: 1, name: 1 });

const optionSetModel =
  mongoose.models?.optionset || mongoose.model("optionset", optionSetSchema);
export default optionSetModel;
