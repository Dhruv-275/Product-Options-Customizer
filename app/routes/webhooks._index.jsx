import { authenticate, sessionStorage } from "../shopify.server";
import sessionModel from "../model/sessionModel";
import merchantInfoModel from "../model/merchantInfoModel";
import optionSetModel from "../model/optionSetModel";

export const action = async ({ request }) => {
  const { shop, topic, payload } = await authenticate.webhook(request);
  console.log(`Received ${topic} webhook for ${shop}`);

  try {
    if (topic === "APP_UNINSTALLED") {
      const sessions = await sessionStorage.findSessionsByShop(shop);
      if (sessions?.length) {
        await sessionStorage.deleteSessions(sessions.map((s) => s.id));
      }
      await sessionModel.deleteMany({ shop });
      await merchantInfoModel.findOneAndUpdate(
        { shop },
        { $set: { uninstalledAt: new Date() } },
      );
    } else if (topic === "PRODUCTS_DELETE" && payload?.id) {
      const gid = `gid://shopify/Product/${payload.id}`;
      await optionSetModel.updateMany(
        { shop },
        {
          $pull: {
            productAssignments: { id: { $in: [gid, String(payload.id)] } },
            excludedProducts: { id: { $in: [gid, String(payload.id)] } },
          },
        },
      );
    } else if (topic === "COLLECTIONS_DELETE" && payload?.id) {
      const gid = `gid://shopify/Collection/${payload.id}`;
      await optionSetModel.updateMany(
        { shop },
        {
          $pull: {
            collectionAssignments: { id: { $in: [gid, String(payload.id)] } },
            excludedCollections: { id: { $in: [gid, String(payload.id)] } },
          },
        },
      );
    }
  } catch (err) {
    console.error(`Webhook ${topic} handler error for ${shop}:`, err.message);
  }

  return new Response(null, { status: 200 });
};
