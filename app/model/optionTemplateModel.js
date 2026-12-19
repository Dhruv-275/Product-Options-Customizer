import mongoose from "mongoose";

const optionTemplateSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    category: { type: String, required: true, index: true },
    thumbnail: { type: String, default: "" },
    popular: { type: Boolean, default: false },
    recommended: { type: Boolean, default: false },
    fieldConfiguration: { type: [mongoose.Schema.Types.Mixed], default: [] },
    groupConfiguration: { type: [mongoose.Schema.Types.Mixed], default: [] },
    designConfiguration: { type: mongoose.Schema.Types.Mixed, default: {} },
    personalizationConfiguration: { type: mongoose.Schema.Types.Mixed, default: {} },
    defaultPricingConfiguration: { type: mongoose.Schema.Types.Mixed, default: {} },
    translationsConfiguration: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true },
);

const optionTemplateModel =
  mongoose.models?.optiontemplate ||
  mongoose.model("optiontemplate", optionTemplateSchema);
export default optionTemplateModel;
