import mongoose from "mongoose";

const analyticsEventSchema = new mongoose.Schema(
  {
    shop: { type: String, required: true, index: true },
    optionSetId: { type: String, default: "", index: true },
    optionSetName: { type: String, default: "" },
    productId: { type: String, default: "", index: true },
    productTitle: { type: String, default: "" },
    fieldType: { type: String, default: "" },
    fieldKey: { type: String, default: "" },
    eventType: {
      type: String,
      required: true,
      enum: [
        "impression",
        "field_interaction",
        "field_selection",
        "validation_failure",
        "customization_completed",
        "add_to_cart",
        "cart_updated",
      ],
      index: true,
    },
    sessionHash: { type: String, default: "" },
    dedupeKey: { type: String, default: "" },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false },
);

analyticsEventSchema.index({ shop: 1, timestamp: -1 });
analyticsEventSchema.index({ shop: 1, optionSetId: 1, eventType: 1, timestamp: -1 });
analyticsEventSchema.index({ shop: 1, dedupeKey: 1 });

const analyticsEventModel =
  mongoose.models?.analyticsevent ||
  mongoose.model("analyticsevent", analyticsEventSchema);
export default analyticsEventModel;
