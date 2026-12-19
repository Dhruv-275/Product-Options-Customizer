import { useState } from "react";
import { useLoaderData, useNavigate } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { getAnalyticsDashboard } from "../services/analyticsService.server";

export const loader = async ({ request }) => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);

  const range = url.searchParams.get("range") || "30d";
  const startDate = url.searchParams.get("startDate") || "";
  const endDate = url.searchParams.get("endDate") || "";
  const optionSetId = url.searchParams.get("optionSetId") || "";
  const productId = url.searchParams.get("productId") || "";

  const dashboard = await getAnalyticsDashboard(session.shop, {
    range,
    startDate,
    endDate,
    optionSetId,
    productId,
  });

  return {
    dashboard,
    filters: { range, startDate, endDate, optionSetId, productId },
  };
};

export default function AnalyticsPage() {
  const { dashboard, filters } = useLoaderData();
  const navigate = useNavigate();

  const [range, setRange] = useState(filters.range);
  const [startDate, setStartDate] = useState(filters.startDate);
  const [endDate, setEndDate] = useState(filters.endDate);
  const [optionSetId, setOptionSetId] = useState(filters.optionSetId);

  const applyFilters = (next = {}) => {
    const params = new URLSearchParams();
    const r = next.range ?? range;
    const sd = next.startDate ?? startDate;
    const ed = next.endDate ?? endDate;
    const os = next.optionSetId ?? optionSetId;
    params.set("range", r);
    if (r === "custom" && sd) params.set("startDate", sd);
    if (r === "custom" && ed) params.set("endDate", ed);
    if (os) params.set("optionSetId", os);
    navigate(`/app/analytics?${params.toString()}`);
  };

  const { summary, timeline, topOptionSets, topFieldTypes, productPerformance, definitions, optionSetsList } =
    dashboard;

  const maxTimelineVal = Math.max(
    1,
    ...timeline.map((d) => Math.max(d.impressions, d.interactions, d.addToCarts)),
  );
  const maxFieldInteraction = Math.max(1, ...topFieldTypes.map((f) => f.interactions));

  return (
    <s-page heading="Analytics">
      {/* Filters Bar */}
      <s-section>
        <div className="pc-card">
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
            <div className="pc-field" style={{ marginBottom: 0, minWidth: 160 }}>
              <label className="pc-label" htmlFor="an-range">Date Range</label>
              <select
                id="an-range"
                className="pc-select"
                value={range}
                onChange={(e) => {
                  setRange(e.target.value);
                  if (e.target.value !== "custom") applyFilters({ range: e.target.value });
                }}
              >
                <option value="today">Today</option>
                <option value="7d">Last 7 days</option>
                <option value="30d">Last 30 days</option>
                <option value="90d">Last 90 days</option>
                <option value="custom">Custom range</option>
              </select>
            </div>

            {range === "custom" && (
              <>
                <div className="pc-field" style={{ marginBottom: 0 }}>
                  <label className="pc-label" htmlFor="an-start">Start Date</label>
                  <input
                    id="an-start"
                    type="date"
                    className="pc-input"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
                <div className="pc-field" style={{ marginBottom: 0 }}>
                  <label className="pc-label" htmlFor="an-end">End Date</label>
                  <input
                    id="an-end"
                    type="date"
                    className="pc-input"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
              </>
            )}

            <div className="pc-field" style={{ marginBottom: 0, minWidth: 220 }}>
              <label className="pc-label" htmlFor="an-os">Option Set</label>
              <select
                id="an-os"
                className="pc-select"
                value={optionSetId}
                onChange={(e) => {
                  setOptionSetId(e.target.value);
                  applyFilters({ optionSetId: e.target.value });
                }}
              >
                <option value="">All Option Sets</option>
                {optionSetsList.map((os) => (
                  <option key={os.id} value={os.id}>
                    {os.name}
                  </option>
                ))}
              </select>
            </div>

            <button type="button" className="pc-btn pc-btn-primary" onClick={() => applyFilters()}>
              Apply Filters
            </button>
          </div>
          <div style={{ fontSize: 12, color: "var(--pc-text-subdued)", marginTop: 8 }}>
            Showing real tracked storefront events from {dashboard.range.startDate} to{" "}
            {dashboard.range.endDate}. No simulated data.
          </div>
        </div>
      </s-section>

      {/* Summary Cards */}
      <s-section heading="Summary Metrics">
        <div className="pc-grid-3">
          <div className="pc-card">
            <div className="pc-help">Option Sets (Active / Total)</div>
            <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>
              {summary.activeOptionSets} / {summary.totalOptionSets}
            </div>
          </div>
          <div className="pc-card">
            <div className="pc-help">Total Impressions</div>
            <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{summary.impressions}</div>
          </div>
          <div className="pc-card">
            <div className="pc-help">Field Interactions</div>
            <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{summary.interactions}</div>
          </div>
          <div className="pc-card">
            <div className="pc-help">Customization Completion Rate</div>
            <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4, color: "var(--pc-success)" }}>
              {summary.completionRate}%
            </div>
            <div className="pc-help">{summary.completions} completed customizations</div>
          </div>
          <div className="pc-card">
            <div className="pc-help">Add-to-Cart Conversion Rate</div>
            <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4, color: "var(--pc-accent)" }}>
              {summary.addToCartRate}%
            </div>
            <div className="pc-help">{summary.addToCarts} customized add-to-cart events</div>
          </div>
          <div className="pc-card">
            <div className="pc-help">Validation Failures Caught</div>
            <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>
              {summary.validationFailures}
            </div>
          </div>
        </div>
      </s-section>

      {/* Activity Chart */}
      <s-section heading="Customization Activity Over Time">
        <div className="pc-card">
          {timeline.length === 0 ? (
            <div style={{ padding: 24, textAlign: "center", color: "var(--pc-text-subdued)" }}>
              No storefront customization events recorded in this period yet. Once shoppers view
              and interact with your published option sets, daily activity trends will appear here.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", gap: 16, fontSize: 12 }}>
                <span><strong style={{ color: "#2563eb" }}>■</strong> Impressions</span>
                <span><strong style={{ color: "#10b981" }}>■</strong> Interactions</span>
                <span><strong style={{ color: "#f59e0b" }}>■</strong> Add to Cart</span>
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-end",
                  gap: 8,
                  height: 180,
                  paddingTop: 12,
                  borderBottom: "1px solid var(--pc-border)",
                  overflowX: "auto",
                }}
              >
                {timeline.map((row) => (
                  <div
                    key={row.day}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      minWidth: 44,
                      flex: 1,
                    }}
                    title={`${row.day}: ${row.impressions} imp, ${row.interactions} int, ${row.addToCarts} ATC`}
                  >
                    <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 140 }}>
                      <div
                        style={{
                          width: 8,
                          height: `${Math.max(2, (row.impressions / maxTimelineVal) * 135)}px`,
                          background: "#2563eb",
                          borderRadius: "2px 2px 0 0",
                        }}
                      />
                      <div
                        style={{
                          width: 8,
                          height: `${Math.max(2, (row.interactions / maxTimelineVal) * 135)}px`,
                          background: "#10b981",
                          borderRadius: "2px 2px 0 0",
                        }}
                      />
                      <div
                        style={{
                          width: 8,
                          height: `${Math.max(2, (row.addToCarts / maxTimelineVal) * 135)}px`,
                          background: "#f59e0b",
                          borderRadius: "2px 2px 0 0",
                        }}
                      />
                    </div>
                    <div style={{ fontSize: 10, color: "var(--pc-text-subdued)", marginTop: 4 }}>
                      {row.day.slice(5)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </s-section>

      {/* Popular Option Sets & Field Types */}
      <s-section heading="Performance Breakdown">
        <div className="pc-grid-2">
          <div className="pc-card">
            <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>Most Popular Option Sets</h3>
            {topOptionSets.length === 0 ? (
              <p className="pc-help">No option-set engagement recorded yet.</p>
            ) : (
              <div className="pc-table-wrap">
                <table className="pc-table">
                  <thead>
                    <tr>
                      <th>Option Set</th>
                      <th>Impressions</th>
                      <th>Interactions</th>
                      <th>Add to Cart</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topOptionSets.map((row) => (
                      <tr key={row.optionSetId}>
                        <td>{row.name}</td>
                        <td>{row.impressions}</td>
                        <td>{row.interactions}</td>
                        <td>{row.addToCarts}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="pc-card">
            <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>Most Popular Field Types</h3>
            {topFieldTypes.length === 0 ? (
              <p className="pc-help">No field interaction data recorded yet.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {topFieldTypes.map((row) => (
                  <div key={row.fieldType}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 3 }}>
                      <strong>{row.fieldType}</strong>
                      <span>{row.interactions} interactions</span>
                    </div>
                    <div style={{ height: 8, background: "#e5e7eb", borderRadius: 999 }}>
                      <div
                        style={{
                          width: `${Math.round((row.interactions / maxFieldInteraction) * 100)}%`,
                          height: "100%",
                          background: "#2563eb",
                          borderRadius: 999,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </s-section>

      {/* Product Performance & Definitions */}
      <s-section heading="Product Performance & Metric Definitions">
        <div className="pc-grid-2">
          <div className="pc-card">
            <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>Top Customized Products</h3>
            {productPerformance.length === 0 ? (
              <p className="pc-help">No product-level events recorded yet.</p>
            ) : (
              <div className="pc-table-wrap">
                <table className="pc-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Impressions</th>
                      <th>Add to Cart</th>
                      <th>Validation Errors</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productPerformance.map((p) => (
                      <tr key={p.productId}>
                        <td>{p.title}</td>
                        <td>{p.impressions}</td>
                        <td>{p.addToCarts}</td>
                        <td>{p.validationFailures}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="pc-card">
            <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>Event Definitions</h3>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: "var(--pc-text-subdued)", lineHeight: 1.65 }}>
              <li><strong>Impressions:</strong> {definitions.impressions}</li>
              <li><strong>Interactions:</strong> {definitions.interactions}</li>
              <li><strong>Completion Rate:</strong> {definitions.completionRate}</li>
              <li><strong>Add-to-Cart Rate:</strong> {definitions.addToCartRate}</li>
            </ul>
          </div>
        </div>
      </s-section>
    </s-page>
  );
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
