import { authenticate } from "../shopify.server";
import { recordAnalyticsEvent } from "../services/analyticsService.server";

export const action = async ({ request }) => {
  const { session } = await authenticate.public.appProxy(request);
  const url = new URL(request.url);
  const shop = session?.shop || url.searchParams.get("shop");

  if (!shop) {
    return Response.json({ ok: false, error: "Unauthorized shop context" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const res = await recordAnalyticsEvent({
      shop,
      optionSetId: body.optionSetId,
      optionSetName: body.optionSetName,
      productId: body.productId,
      productTitle: body.productTitle,
      fieldType: body.fieldType,
      fieldKey: body.fieldKey,
      eventType: body.eventType,
      sessionIdentifier: body.sessionId || request.headers.get("user-agent") || "",
      dedupeKey: body.dedupeKey || "",
      metadata: body.metadata || {},
    });

    return Response.json({ ok: true, ...res });
  } catch (err) {
    return Response.json({ ok: false, error: err.message }, { status: 400 });
  }
};
