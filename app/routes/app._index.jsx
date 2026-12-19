import { useState } from "react";
import { Link, useLoaderData, useNavigate } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { fetchStoreSummary, fetchThemesStatus } from "../services/shopifyGraphql.server";
import { getOptionSetSummaryStats, listOptionSets } from "../services/optionSetService.server";
import { getAnalyticsDashboard } from "../services/analyticsService.server";
import { getStoreSettings } from "../services/settingsService.server";
import merchantInfoModel from "../model/merchantInfoModel";

export const loader = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;

  const [storeSummary, stats, recentSets, analytics, settingsData, merchantDoc, themesStatus] =
    await Promise.all([
      fetchStoreSummary(admin),
      getOptionSetSummaryStats(shop),
      listOptionSets(shop, { page: 1, pageSize: 5 }),
      getAnalyticsDashboard(shop, { range: "30d" }),
      getStoreSettings(shop),
      merchantInfoModel.findOne({ shop }).lean(),
      fetchThemesStatus(admin),
    ]);

  const allSets = recentSets.items || [];
  const hasCustomizedDesign = allSets.some(
    (os) =>
      os.designSettings?.colors?.selected !== "#2563eb" ||
      os.designSettings?.layout?.mode !== "vertical" ||
      Boolean(os.designSettings?.display?.customCss),
  );

  const checklist = [
    {
      id: "create_set",
      title: "Create your first option set",
      done: stats.totalOptionSets > 0,
      ctaLabel: "Create Option Set",
      to: "/app/option-sets/templates",
    },
    {
      id: "add_fields",
      title: "Add customization fields",
      done: stats.totalFields > 0,
      ctaLabel: allSets[0] ? "Open Editor" : "Pick Template",
      to: allSets[0] ? `/app/option-sets/${allSets[0].id}` : "/app/option-sets/templates",
    },
    {
      id: "assign_products",
      title: "Assign products or collections",
      done:
        stats.assignedProductsCount > 0 ||
        stats.assignedCollectionsCount > 0 ||
        stats.hasAllProductsSet,
      ctaLabel: "Assign Products",
      to: allSets[0] ? `/app/option-sets/${allSets[0].id}?tab=products` : "/app/option-sets",
    },
    {
      id: "customize_appearance",
      title: "Customize storefront appearance",
      done: hasCustomizedDesign || stats.activeOptionSets > 0,
      ctaLabel: "Design Options",
      to: allSets[0] ? `/app/option-sets/${allSets[0].id}?tab=design` : "/app/settings",
    },
    {
      id: "activate_theme",
      title: "Activate the app block in your theme",
      done: Boolean(settingsData.settings?.storefront?.enabled) && stats.activeOptionSets > 0,
      ctaLabel: "Theme Setup",
      to: "/app/settings#integration",
    },
    {
      id: "test_storefront",
      title: "Test the storefront experience",
      done: analytics.summary.impressions > 0,
      ctaLabel: "View Analytics",
      to: "/app/analytics",
    },
    {
      id: "publish_set",
      title: "Publish your option set",
      done: stats.activeOptionSets > 0,
      ctaLabel: "Manage Option Sets",
      to: "/app/option-sets",
    },
  ];

  return {
    shop,
    storeName: storeSummary?.name || merchantDoc?.shopOwnerName || shop,
    primaryDomainUrl: storeSummary?.primaryDomain?.url || `https://${shop}`,
    stats,
    analyticsSummary: analytics.summary,
    checklist,
    mainThemeName: themesStatus?.mainTheme?.name || null,
  };
};

const FEATURES = [
  {
    title: "Advanced Product Options",
    description: "33+ field types including text inputs, dropdowns, switches, date/time pickers, and dimensions.",
    icon: "🧩",
    to: "/app/option-sets/templates",
    actionLabel: "Browse Fields",
  },
  {
    title: "Collection-Based Customization",
    description: "Apply option sets dynamically across collections with product & collection exclusions.",
    icon: "🗂️",
    to: "/app/option-sets",
    actionLabel: "Manage Assignments",
  },
  {
    title: "Conditional Logic",
    description: "Show or hide fields and option groups dynamically based on customer selections.",
    icon: "🔀",
    to: "/app/option-sets/templates",
    actionLabel: "Explore Logic",
  },
  {
    title: "Image & Color Swatches",
    description: "Interactive color tiles, material pattern swatches, and button groups with tooltips.",
    icon: "🎨",
    to: "/app/option-sets/templates",
    actionLabel: "Create Swatches",
  },
  {
    title: "Custom Pricing",
    description: "Fixed, percentage, per-character, area, volume, conditional, and formula pricing rules.",
    icon: "💲",
    to: "/app/settings",
    actionLabel: "Pricing Settings",
  },
  {
    title: "File Uploads",
    description: "Validated image & PDF customer uploads with magic-byte verification and signed access.",
    icon: "📎",
    to: "/app/option-sets/templates",
    actionLabel: "Configure Uploads",
  },
  {
    title: "Product Personalization",
    description: "Live monogram, engraving, font selector, and image overlay preview directly on products.",
    icon: "✍️",
    to: "/app/option-sets/templates",
    actionLabel: "Start Personalizing",
  },
  {
    title: "Live Preview",
    description: "Desktop, tablet, and mobile visual editor preview with zoom and instant style updates.",
    icon: "👁️",
    to: "/app/option-sets",
    actionLabel: "Open Editor",
  },
  {
    title: "Advanced Calculations",
    description: "Width × height × depth dimension pricing with unit conversion, rounding, and server verification.",
    icon: "📐",
    to: "/app/option-sets/templates",
    actionLabel: "Try Dimension Templates",
  },
];

const WORKFLOW_STEPS = [
  "Create Option Set",
  "Add Fields",
  "Assign Products",
  "Customize Design",
  "Publish",
  "Customer Customizes Product",
  "Add to Cart",
];

const FAQS = [
  {
    q: "How do I display customization options on my product pages?",
    a: "Publish an option set, assign it to products or collections, then open Online Store → Themes → Customize → Product page and add the 'Product Custom Options' app block.",
  },
  {
    q: "How does extra customization pricing work at checkout?",
    a: "Shopify prevents themes from arbitrarily overriding base variant prices. You can show display-only estimates in line-item properties OR link a real Shopify add-on product/variant in Settings → Cart Settings so surcharges are charged in checkout.",
  },
  {
    q: "Do draft edits affect my live store?",
    a: "No. Published option sets serve a frozen published snapshot until you click Publish again.",
  },
];

export default function HomePage() {
  const { shop, storeName, primaryDomainUrl, stats, analyticsSummary, checklist, mainThemeName } =
    useLoaderData();
  const navigate = useNavigate();
  const [showSetupGuide, setShowSetupGuide] = useState(false);

  const completedCount = checklist.filter((c) => c.done).length;
  const progressPct = Math.round((completedCount / checklist.length) * 100);
  const themeEditorUrl = `https://${shop}/admin/themes/current/editor?template=product`;

  return (
    <s-page heading="Product & Collection Customization">
      <s-button
        slot="primary-action"
        variant="primary"
        onClick={() => navigate("/app/option-sets/templates")}
      >
        Create Option Set
      </s-button>
      <s-button
        slot="secondary-actions"
        onClick={() => navigate("/app/option-sets")}
      >
        Manage Option Sets
      </s-button>

      {/* A. Welcome Section */}
      <s-section>
        <div className="pc-card">
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 16 }}>
            <div style={{ maxWidth: 680 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                <span className="pc-badge pc-badge-info">{storeName}</span>
                {mainThemeName && (
                  <span className="pc-badge pc-badge-active">Theme: {mainThemeName}</span>
                )}
              </div>
              <h2 style={{ margin: "0 0 8px", fontSize: 20, fontWeight: 700 }}>
                Welcome to Product &amp; Collection Customization
              </h2>
              <p style={{ margin: "0 0 14px", color: "var(--pc-text-subdued)", lineHeight: 1.5 }}>
                Build unlimited product customizers with 33 field types, conditional logic, swatches,
                file uploads, and dimension pricing. Assign option sets to specific products,
                collections, or your entire catalog and sync them natively to your Online Store 2.0 theme.
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <Link to="/app/option-sets/templates" className="pc-btn pc-btn-primary">
                  Create Option Set
                </Link>
                <Link to="/app/option-sets/templates" className="pc-btn">
                  Explore Templates
                </Link>
                <button
                  type="button"
                  className="pc-btn"
                  onClick={() => setShowSetupGuide((prev) => !prev)}
                >
                  {showSetupGuide ? "Hide Setup Guide" : "Setup Guide"}
                </button>
                <a
                  href={themeEditorUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="pc-btn"
                >
                  Open Theme Editor ↗
                </a>
              </div>
            </div>
          </div>

          {showSetupGuide && (
            <div
              style={{
                marginTop: 16,
                padding: 14,
                background: "#f9fafb",
                border: "1px solid var(--pc-border)",
                borderRadius: 8,
              }}
            >
              <h3 style={{ margin: "0 0 8px", fontSize: 14 }}>Quick Storefront Activation Guide</h3>
              <ol style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7, fontSize: 13 }}>
                <li>Create an option set from a template or start from scratch under <strong>Option Sets</strong>.</li>
                <li>Configure your customization fields, conditional rules, and pricing in the Visual Editor.</li>
                <li>Assign target products or collections in the <strong>Products</strong> tab and click <strong>Publish</strong>.</li>
                <li>Open <strong>Online Store → Themes → Customize</strong> on your Product template and add the <strong>Product Custom Options</strong> app block.</li>
                <li>Preview your product page on <a href={primaryDomainUrl} target="_blank" rel="noreferrer">{primaryDomainUrl}</a> and test Add to Cart.</li>
              </ol>
            </div>
          )}
        </div>
      </s-section>

      {/* E. Dashboard Statistics */}
      <s-section heading="Store Overview">
        <div className="pc-grid-4">
          <div className="pc-card">
            <div style={{ fontSize: 12, color: "var(--pc-text-subdued)" }}>Total Option Sets</div>
            <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{stats.totalOptionSets}</div>
            <div style={{ fontSize: 12, color: "var(--pc-text-subdued)", marginTop: 4 }}>
              {stats.activeOptionSets} active · {stats.draftOptionSets} draft
            </div>
          </div>
          <div className="pc-card">
            <div style={{ fontSize: 12, color: "var(--pc-text-subdued)" }}>Active Option Sets</div>
            <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4, color: "var(--pc-success)" }}>
              {stats.activeOptionSets}
            </div>
            <div style={{ fontSize: 12, color: "var(--pc-text-subdued)", marginTop: 4 }}>
              {stats.disabledOptionSets} disabled
            </div>
          </div>
          <div className="pc-card">
            <div style={{ fontSize: 12, color: "var(--pc-text-subdued)" }}>Products Assigned</div>
            <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>
              {stats.hasAllProductsSet ? "All Catalog" : stats.assignedProductsCount}
            </div>
            <div style={{ fontSize: 12, color: "var(--pc-text-subdued)", marginTop: 4 }}>
              {stats.assignedCollectionsCount} collections linked
            </div>
          </div>
          <div className="pc-card">
            <div style={{ fontSize: 12, color: "var(--pc-text-subdued)" }}>30-Day Submissions / Cart</div>
            <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>
              {analyticsSummary.completions} / {analyticsSummary.addToCarts}
            </div>
            <div style={{ fontSize: 12, color: "var(--pc-text-subdued)", marginTop: 4 }}>
              {analyticsSummary.impressions} impressions · {analyticsSummary.interactions} interactions
            </div>
          </div>
        </div>
      </s-section>

      {/* B. Getting Started Checklist */}
      <s-section heading={`Getting Started (${completedCount}/${checklist.length} completed — ${progressPct}%)`}>
        <div className="pc-card">
          <div style={{ marginBottom: 14 }}>
            <div
              style={{
                height: 8,
                background: "#e5e7eb",
                borderRadius: 999,
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${progressPct}%`,
                  height: "100%",
                  background: "#007f5f",
                  transition: "width 0.3s ease",
                }}
              />
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {checklist.map((item, idx) => (
              <div
                key={item.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "8px 10px",
                  border: "1px solid var(--pc-border)",
                  borderRadius: 8,
                  background: item.done ? "#f4fbf8" : "#ffffff",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: "50%",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 12,
                      fontWeight: 700,
                      background: item.done ? "#007f5f" : "#e5e7eb",
                      color: item.done ? "#ffffff" : "#374151",
                    }}
                  >
                    {item.done ? "✓" : idx + 1}
                  </span>
                  <span style={{ fontSize: 13, fontWeight: item.done ? 500 : 600 }}>
                    {item.title}
                  </span>
                </div>
                <Link to={item.to} className="pc-btn pc-btn-sm">
                  {item.ctaLabel}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </s-section>

      {/* D. How It Works */}
      <s-section heading="How It Works">
        <div className="pc-card">
          <div className="pc-workflow-chain">
            {WORKFLOW_STEPS.map((step, i) => (
              <div key={step} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <div className="pc-workflow-step">
                  <span style={{ color: "var(--pc-accent)", marginRight: 6 }}>{i + 1}.</span>
                  {step}
                </div>
                {i < WORKFLOW_STEPS.length - 1 && (
                  <span style={{ color: "var(--pc-text-subdued)", fontWeight: 700 }}>→</span>
                )}
              </div>
            ))}
          </div>
        </div>
      </s-section>

      {/* C. Feature Overview */}
      <s-section heading="Customization Capabilities">
        <div className="pc-grid-3">
          {FEATURES.map((feat) => (
            <div
              key={feat.title}
              className="pc-card"
              style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 10 }}
            >
              <div>
                <div style={{ fontSize: 22, marginBottom: 6 }}>{feat.icon}</div>
                <h3 style={{ margin: "0 0 6px", fontSize: 15, fontWeight: 600 }}>{feat.title}</h3>
                <p style={{ margin: 0, fontSize: 13, color: "var(--pc-text-subdued)", lineHeight: 1.45 }}>
                  {feat.description}
                </p>
              </div>
              <div>
                <Link to={feat.to} className="pc-btn pc-btn-sm">
                  {feat.actionLabel}
                </Link>
              </div>
            </div>
          ))}
        </div>
      </s-section>

      {/* F. Help & Documentation */}
      <s-section heading="Help & Documentation">
        <div className="pc-grid-2">
          <div className="pc-card">
            <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>Frequently Asked Questions</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {FAQS.map((faq) => (
                <div key={faq.q} style={{ borderBottom: "1px solid var(--pc-border)", paddingBottom: 8 }}>
                  <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>{faq.q}</div>
                  <div style={{ fontSize: 12, color: "var(--pc-text-subdued)", lineHeight: 1.45 }}>{faq.a}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="pc-card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12 }}>
            <div>
              <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>Documentation & Support</h3>
              <p style={{ margin: "0 0 10px", fontSize: 13, color: "var(--pc-text-subdued)", lineHeight: 1.5 }}>
                Need help configuring Theme App Extensions, custom calculation formulas, or file upload limits?
                Reach our team directly or inspect Shopify&apos;s official Theme App Extension docs.
              </p>
              <div
                style={{
                  padding: 12,
                  background: "#f9fafb",
                  border: "1px dashed var(--pc-border-strong)",
                  borderRadius: 8,
                  fontSize: 12,
                  color: "var(--pc-text-subdued)",
                }}
              >
                <strong>Walkthrough Video Slot:</strong> Configure <code>SUPPORT_VIDEO_URL</code> in your environment
                or use the interactive Setup Guide above for step-by-step theme activation.
              </div>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <Link to="/app/contact" className="pc-btn pc-btn-primary">
                Contact Support
              </Link>
              <a
                href="https://shopify.dev/docs/apps/build/online-store/theme-app-extensions"
                target="_blank"
                rel="noreferrer"
                className="pc-btn"
              >
                Shopify Extension Docs ↗
              </a>
            </div>
          </div>
        </div>
      </s-section>
    </s-page>
  );
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
