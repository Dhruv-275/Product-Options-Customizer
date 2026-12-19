import mongoose from "mongoose";
const merchantSchema = new mongoose.Schema(
    {
        shop: { type: String, required: true, unique: true },
        shopOwnerName: String,
        email: String,
        phone: String,
        ianaTimezone: String,
        currencyCode: String,
        checkout_api_supported: Boolean,
        feedback: String,
        installedAt: { type: Date, default: Date.now },
        uninstalledAt: { type: Date, default: null },
        onboardingDismissed: { type: Boolean, default: false },
    },
    {
        timestamps: true,
    },
);

const merchantInfoModel = mongoose.models?.merchantinfo || mongoose.model("merchantinfo", merchantSchema);
export default merchantInfoModel;