import analyticsEventModel from "../model/analyticsEventModel.js";
import optionSetModel from "../model/optionSetModel.js";
import { hashSensitiveIdentifier } from "./proxyAuth.server.js";

export const VALID_ANALYTICS_EVENT_TYPES = new Set([
  "impression",
  "field_interaction",
  "field_selection",
  "validation_failure",
  "customization_completed",
  "add_to_cart",
  "cart_updated",
]);

export const ANALYTICS_METRIC_DEFINITIONS = {
  impressions: "Unique option-set render events per storefront session/product page view (deduplicated within 5 minutes).",
  interactions: "Field interaction and selection events triggered by shoppers while configuring options.",
  completionRate: "Percentage of option-set impressions that resulted in a valid completed customization.",
  addToCartRate: "Percentage of option-set impressions that led to a customized Add to Cart submission.",
};

/**
 * Records a storefront analytics event with server-side validation and deduplication
 * so page refreshes or rapid duplicate triggers do not inflate metrics.
 */
export async function recordAnalyticsEvent({
  shop,
  optionSetId = "",
  optionSetName = "",
  productId = "",
  productTitle = "",
  fieldType = "",
  fieldKey = "",
  eventType,
  sessionIdentifier = "",
  dedupeKey = "",
  metadata = {},
}) {
  if (!shop || !VALID_ANALYTICS_EVENT_TYPES.has(eventType)) {
    throw new Error("Invalid analytics event payload.");
  }

  const sessionHash = hashSensitiveIdentifier(sessionIdentifier || `${shop}:${Date.now()}`);
  const effectiveDedupeKey =
    dedupeKey ||
    (eventType === "impression" || eventType === "customization_completed"
      ? `${eventType}:${optionSetId}:${productId}:${sessionHash}`
      : "");

  if (effectiveDedupeKey) {
    const windowMinutes = eventType === "customization_completed" ? 30 : 5;
    const cutoff = new Date(Date.now() - windowMinutes * 60 * 1000);
    const existing = await analyticsEventModel
      .findOne({
        shop,
        dedupeKey: effectiveDedupeKey,
        timestamp: { $gte: cutoff },
      })
      .lean();
    if (existing) {
      return { recorded: false, deduplicated: true };
    }
  }

  await analyticsEventModel.create({
    shop,
    optionSetId: String(optionSetId || ""),
    optionSetName: String(optionSetName || ""),
    productId: String(productId || ""),
    productTitle: String(productTitle || ""),
    fieldType: String(fieldType || ""),
    fieldKey: String(fieldKey || ""),
    eventType,
    sessionHash,
    dedupeKey: effectiveDedupeKey,
    metadata: metadata && typeof metadata === "object" ? metadata : {},
    timestamp: new Date(),
  });

  return { recorded: true, deduplicated: false };
}

function getDateRangeBounds(range, startDate, endDate) {
  const now = new Date();
  let end = now;
  let start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  if (range === "today") {
    start = new Date(now);
    start.setHours(0, 0, 0, 0);
  } else if (range === "7d") {
    start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  } else if (range === "30d") {
    start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  } else if (range === "90d") {
    start = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
  } else if (range === "custom" && startDate && endDate) {
    const parsedStart = new Date(startDate);
    const parsedEnd = new Date(endDate);
    if (!Number.isNaN(parsedStart.getTime()) && !Number.isNaN(parsedEnd.getTime())) {
      start = parsedStart;
      end = parsedEnd;
      end.setHours(23, 59, 59, 999);
    }
  }
  return { start, end };
}

export async function getAnalyticsDashboard(
  shop,
  { range = "30d", startDate = "", endDate = "", optionSetId = "", productId = "" } = {},
) {
  const { start, end } = getDateRangeBounds(range, startDate, endDate);
  const match = {
    shop,
    timestamp: { $gte: start, $lte: end },
  };
  if (optionSetId) match.optionSetId = optionSetId;
  if (productId) match.productId = productId;

  const [
    optionSets,
    eventCountsAgg,
    timelineAgg,
    topOptionSetsAgg,
    topFieldTypesAgg,
    productPerfAgg,
  ] = await Promise.all([
    optionSetModel.find({ shop }).select("name status").lean(),
    analyticsEventModel.aggregate([
      { $match: match },
      { $group: { _id: "$eventType", count: { $sum: 1 } } },
    ]),
    analyticsEventModel.aggregate([
      { $match: match },
      {
        $group: {
          _id: {
            day: { $dateToString: { format: "%Y-%m-%d", date: "$timestamp" } },
            eventType: "$eventType",
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { "_id.day": 1 } },
    ]),
    analyticsEventModel.aggregate([
      { $match: { ...match, optionSetId: { $ne: "" } } },
      {
        $group: {
          _id: "$optionSetId",
          name: { $last: "$optionSetName" },
          impressions: { $sum: { $cond: [{ $eq: ["$eventType", "impression"] }, 1, 0] } },
          interactions: {
            $sum: {
              $cond: [{ $in: ["$eventType", ["field_interaction", "field_selection"]] }, 1, 0],
            },
          },
          completions: {
            $sum: { $cond: [{ $eq: ["$eventType", "customization_completed"] }, 1, 0] },
          },
          addToCarts: { $sum: { $cond: [{ $eq: ["$eventType", "add_to_cart"] }, 1, 0] } },
        },
      },
      { $sort: { impressions: -1, addToCarts: -1 } },
      { $limit: 10 },
    ]),
    analyticsEventModel.aggregate([
      { $match: { ...match, fieldType: { $ne: "" } } },
      {
        $group: {
          _id: "$fieldType",
          interactions: { $sum: 1 },
        },
      },
      { $sort: { interactions: -1 } },
      { $limit: 10 },
    ]),
    analyticsEventModel.aggregate([
      { $match: { ...match, productId: { $ne: "" } } },
      {
        $group: {
          _id: "$productId",
          title: { $last: "$productTitle" },
          impressions: { $sum: { $cond: [{ $eq: ["$eventType", "impression"] }, 1, 0] } },
          addToCarts: { $sum: { $cond: [{ $eq: ["$eventType", "add_to_cart"] }, 1, 0] } },
          validationFailures: {
            $sum: { $cond: [{ $eq: ["$eventType", "validation_failure"] }, 1, 0] },
          },
        },
      },
      { $sort: { addToCarts: -1, impressions: -1 } },
      { $limit: 10 },
    ]),
  ]);

  const countsByType = {};
  for (const row of eventCountsAgg) {
    countsByType[row._id] = row.count;
  }

  const impressions = countsByType.impression || 0;
  const interactions =
    (countsByType.field_interaction || 0) + (countsByType.field_selection || 0);
  const completions = countsByType.customization_completed || 0;
  const addToCarts = countsByType.add_to_cart || 0;
  const validationFailures = countsByType.validation_failure || 0;

  const completionRate =
    impressions > 0 ? Number(((completions / impressions) * 100).toFixed(1)) : 0;
  const addToCartRate =
    impressions > 0 ? Number(((addToCarts / impressions) * 100).toFixed(1)) : 0;

  const dayMap = new Map();
  for (const row of timelineAgg) {
    const day = row._id.day;
    if (!dayMap.has(day)) {
      dayMap.set(day, { day, impressions: 0, interactions: 0, completions: 0, addToCarts: 0 });
    }
    const bucket = dayMap.get(day);
    if (row._id.eventType === "impression") bucket.impressions += row.count;
    if (
      row._id.eventType === "field_interaction" ||
      row._id.eventType === "field_selection"
    ) {
      bucket.interactions += row.count;
    }
    if (row._id.eventType === "customization_completed") bucket.completions += row.count;
    if (row._id.eventType === "add_to_cart") bucket.addToCarts += row.count;
  }

  const optionSetNameMap = new Map(optionSets.map((o) => [String(o._id), o.name]));

  return {
    range: {
      preset: range,
      startDate: start.toISOString().slice(0, 10),
      endDate: end.toISOString().slice(0, 10),
    },
    summary: {
      totalOptionSets: optionSets.length,
      activeOptionSets: optionSets.filter((o) => o.status === "active").length,
      impressions,
      interactions,
      completions,
      addToCarts,
      validationFailures,
      completionRate,
      addToCartRate,
    },
    timeline: [...dayMap.values()],
    topOptionSets: topOptionSetsAgg.map((r) => ({
      optionSetId: r._id,
      name: optionSetNameMap.get(r._id) || r.name || "Deleted Option Set",
      impressions: r.impressions,
      interactions: r.interactions,
      completions: r.completions,
      addToCarts: r.addToCarts,
    })),
    topFieldTypes: topFieldTypesAgg.map((r) => ({
      fieldType: r._id,
      interactions: r.interactions,
    })),
    productPerformance: productPerfAgg.map((r) => ({
      productId: r._id,
      title: r.title || r._id,
      impressions: r.impressions,
      addToCarts: r.addToCarts,
      validationFailures: r.validationFailures,
    })),
    definitions: ANALYTICS_METRIC_DEFINITIONS,
    optionSetsList: optionSets.map((o) => ({ id: String(o._id), name: o.name })),
  };
}
