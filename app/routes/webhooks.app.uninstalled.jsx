import { authenticate, sessionStorage } from "../shopify.server";
import sessionModel from "../model/sessionModel";
import merchantInfoModel from "../model/merchantInfoModel";
import storeSettingsModel from "../model/storeSettingsModel";
import optionSetModel from "../model/optionSetModel";
import analyticsEventModel from "../model/analyticsEventModel";

export const action = async ({ request }) => {
  const { shop, topic } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);

  try {
    const sessions = await sessionStorage.findSessionsByShop(shop);
    if (sessions?.length) {
      await sessionStorage.deleteSessions(sessions.map((s) => s.id));
    }
    await sessionModel.deleteMany({ shop });
    await merchantInfoModel.findOneAndUpdate(
      { shop },
      { $set: { uninstalledAt: new Date() } },
    );

    const settings = await storeSettingsModel.findOne({ shop }).lean();
    if (settings?.privacy?.cleanupOnUninstall) {
      await Promise.all([
        optionSetModel.updateMany({ shop }, { $set: { status: "disabled" } }),
        analyticsEventModel.deleteMany({ shop }),
      ]);
    }
  } catch (err) {
    console.error(`Error handling ${topic} for ${shop}:`, err.message);
  }

  return new Response(null, { status: 200 });
};
