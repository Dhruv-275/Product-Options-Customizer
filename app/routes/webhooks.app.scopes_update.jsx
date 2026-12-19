import { authenticate } from "../shopify.server";
import sessionModel from "../model/sessionModel";

export const action = async ({ request }) => {
  const { payload, session, topic, shop } = await authenticate.webhook(request);

  console.log(`Received ${topic} webhook for ${shop}`);
  const current = Array.isArray(payload?.current) ? payload.current.join(",") : String(payload?.current || "");

  if (session && current) {
    await sessionModel.findOneAndUpdate(
      { shop },
      { $set: { scope: current } },
    );
  }

  return new Response(null, { status: 200 });
};
