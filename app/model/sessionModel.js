import mongoose from "mongoose";
const sessionSchema = new mongoose.Schema(
    {
        shop: { type: String, required: true },
        accessToken: { type: String, required: true },
        refreshToken: {
            type: String,
            default: null,
        },

        expires: {
            type: Date,
            default: null,
        },

        refreshTokenExpires: {
            type: Date,
            default: null,
        },
        scope: String,
    },
    {
        timestamps: true,
    },
);
sessionSchema.index({ shop: 1 });

const sessionModel =
    mongoose.models?.credential || mongoose.model("credential", sessionSchema);
export default sessionModel;
