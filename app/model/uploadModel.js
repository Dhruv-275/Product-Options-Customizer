import mongoose from "mongoose";

const uploadSchema = new mongoose.Schema(
  {
    shop: { type: String, required: true, index: true },
    optionSetId: { type: String, default: "", index: true },
    fieldId: { type: String, default: "" },
    storageKey: { type: String, required: true, unique: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    extension: { type: String, required: true },
    fileSize: { type: Number, required: true },
    checksumSha256: { type: String, required: true },
    accessTokenHash: { type: String, required: true },
    status: {
      type: String,
      enum: ["active", "deleted"],
      default: "active",
    },
    uploadedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

uploadSchema.index({ shop: 1, optionSetId: 1, uploadedAt: -1 });
uploadSchema.index({ shop: 1, checksumSha256: 1 });

const uploadModel =
  mongoose.models?.upload || mongoose.model("upload", uploadSchema);
export default uploadModel;
