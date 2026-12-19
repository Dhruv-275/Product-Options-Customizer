import { useEffect, useState } from "react";
import { useFetcher, useLoaderData } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { getEnvConfig } from "../config.server";
import {
  exportStoreConfiguration,
  getStoreSettings,
  updateStoreSettings,
} from "../services/settingsService.server";
import { fetchThemesStatus } from "../services/shopifyGraphql.server";

export const loader = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const url = new URL(request.url);

  if (url.searchParams.get("export") === "1") {
    const exported = await exportStoreConfiguration(session.shop);
    return new Response(JSON.stringify(exported, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="customizer-config-${session.shop}.json"`,
      },
    });
  }

  const [data, themes] = await Promise.all([
    getStoreSettings(session.shop),
    fetchThemesStatus(admin),
  ]);

  const { addonProductTitle, addonUnitPrice } = getEnvConfig();

  return {
    shop: session.shop,
    settings: data.settings,
    merchant: data.merchant,
    themes,
    addonDefaults: { title: addonProductTitle, unitPrice: addonUnitPrice },
  };
};

export const action = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const body = await request.json().catch(() => ({}));

  try {
    const updated = await updateStoreSettings(session.shop, body.settings || {}, admin);
    return Response.json({ ok: true, settings: updated });
  } catch (err) {
    return Response.json({ ok: false, error: err.message }, { status: 400 });
  }
};

export default function SettingsPage() {
  const { shop, settings: initialSettings, merchant, themes, addonDefaults } = useLoaderData();
  const fetcher = useFetcher();
  const addonFetcher = useFetcher();
  const shopify = useAppBridge();

  const [settings, setSettings] = useState(initialSettings);
  const [activeTab, setActiveTab] = useState("general");

  useEffect(() => {
    if (fetcher.data?.ok) {
      shopify.toast.show("Settings saved");
    } else if (fetcher.data?.error) {
      shopify.toast.show(fetcher.data.error, { isError: true });
    }
  }, [fetcher.data, shopify]);

  useEffect(() => {
    if (addonFetcher.data?.ok && addonFetcher.data.addon) {
      const addon = addonFetcher.data.addon;
      setSettings((prev) => ({
        ...prev,
        cart: {
          ...prev.cart,
          addonProductId: addon.productId,
          addonVariantId: addon.variantId,
          addonVariantTitle: addon.title,
          priceDisplayMode: "linked_variant",
        },
      }));
      shopify.toast.show("Add-on product created & linked for checkout pricing");
    } else if (addonFetcher.data?.error) {
      shopify.toast.show(addonFetcher.data.error, { isError: true });
    }
  }, [addonFetcher.data, shopify]);

  const updateSection = (section, patch) => {
    setSettings((prev) => ({
      ...prev,
      [section]: {
        ...(prev[section] || {}),
        ...patch,
      },
    }));
  };

  const handleSave = () => {
    fetcher.submit(
      JSON.stringify({ settings }),
      { method: "POST", encType: "application/json" },
    );
  };

  const handleCreateAddonProduct = () => {
    addonFetcher.submit(
      JSON.stringify({
        intent: "create_addon_product",
        title: addonDefaults?.title,
        unitPrice: addonDefaults?.unitPrice,
      }),
      {
        method: "POST",
        action: "/api/shopify/resources",
        encType: "application/json",
      },
    );
  };

  const isSaving = fetcher.state !== "idle";
  const isCreatingAddon = addonFetcher.state !== "idle";
  const themeEditorUrl = `https://${shop}/admin/themes/current/editor?template=product`;

  return (
    <s-page heading="Settings">
      <s-button
        slot="primary-action"
        variant="primary"
        onClick={handleSave}
        disabled={isSaving}
      >
        {isSaving ? "Saving..." : "Save Settings"}
      </s-button>

      <s-section>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
          {[
            { id: "general", label: "General" },
            { id: "storefront", label: "Storefront" },
            { id: "cart", label: "Cart & Pricing" },
            { id: "integration", label: "App Integration" },
            { id: "advanced", label: "Advanced" },
            { id: "privacy", label: "Privacy & Data" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`pc-btn ${activeTab === tab.id ? "pc-btn-primary" : ""}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "general" && (
          <div className="pc-card">
            <h3 style={{ margin: "0 0 14px", fontSize: 16 }}>General Settings</h3>
            <div className="pc-grid-2">
              <div className="pc-field">
                <label className="pc-label" htmlFor="set-app-name">App Display Label</label>
                <input
                  id="set-app-name"
                  className="pc-input"
                  value={settings.general.appDisplayName || ""}
                  onChange={(e) => updateSection("general", { appDisplayName: e.target.value })}
                />
              </div>
              <div className="pc-field">
                <label className="pc-label" htmlFor="set-lang">Default Language</label>
                <select
                  id="set-lang"
                  className="pc-select"
                  value={settings.general.defaultLanguage || "en"}
                  onChange={(e) => updateSection("general", { defaultLanguage: e.target.value })}
                >
                  <option value="en">English (en)</option>
                  <option value="es">Spanish (es)</option>
                  <option value="fr">French (fr)</option>
                  <option value="de">German (de)</option>
                  <option value="it">Italian (it)</option>
                  <option value="pt">Portuguese (pt)</option>
                  <option value="ja">Japanese (ja)</option>
                </select>
              </div>
              <div className="pc-field">
                <label className="pc-label" htmlFor="set-currency-disp">Currency Display Format</label>
                <select
                  id="set-currency-disp"
                  className="pc-select"
                  value={settings.general.defaultCurrencyDisplay || "symbol"}
                  onChange={(e) =>
                    updateSection("general", { defaultCurrencyDisplay: e.target.value })
                  }
                >
                  <option value="symbol">Symbol ($10.00)</option>
                  <option value="code">Currency Code (10.00 USD)</option>
                  <option value="both">Symbol + Code ($10.00 USD)</option>
                </select>
              </div>
              <div className="pc-field">
                <label className="pc-label" htmlFor="set-tz">Store Time Zone</label>
                <input
                  id="set-tz"
                  className="pc-input"
                  value={settings.general.timezone || "UTC"}
                  onChange={(e) => updateSection("general", { timezone: e.target.value })}
                />
              </div>
            </div>
            <div
              style={{
                marginTop: 12,
                padding: 12,
                background: "#f9fafb",
                borderRadius: 8,
                fontSize: 13,
              }}
            >
              <strong>Connected Store:</strong> {shop} ·{" "}
              <strong>Owner:</strong> {merchant?.shopOwnerName || "Merchant"} ·{" "}
              <strong>Currency:</strong> {merchant?.currencyCode || "USD"}
            </div>
          </div>
        )}

        {activeTab === "storefront" && (
          <div className="pc-card">
            <h3 style={{ margin: "0 0 14px", fontSize: 16 }}>Storefront Appearance Defaults</h3>
            <div className="pc-field">
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={settings.storefront.enabled !== false}
                  onChange={(e) => updateSection("storefront", { enabled: e.target.checked })}
                />
                Enable storefront customization blocks globally
              </label>
              <span className="pc-help">
                Turn off to temporarily pause all customization widgets across your storefront without deleting option sets.
              </span>
            </div>
            <div className="pc-field">
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={settings.storefront.lazyLoadAssets !== false}
                  onChange={(e) => updateSection("storefront", { lazyLoadAssets: e.target.checked })}
                />
                Defer non-critical storefront assets for faster Core Web Vitals
              </label>
            </div>
            <div className="pc-grid-3">
              <div className="pc-field">
                <label className="pc-label" htmlFor="def-spacing">Default Field Spacing (px)</label>
                <input
                  id="def-spacing"
                  type="number"
                  className="pc-input"
                  value={settings.storefront.defaultDesign?.layout?.fieldSpacing ?? 16}
                  onChange={(e) =>
                    updateSection("storefront", {
                      defaultDesign: {
                        ...settings.storefront.defaultDesign,
                        layout: {
                          ...settings.storefront.defaultDesign?.layout,
                          fieldSpacing: Number(e.target.value) || 16,
                        },
                      },
                    })
                  }
                />
              </div>
              <div className="pc-field">
                <label className="pc-label" htmlFor="def-font-size">Default Font Size (px)</label>
                <input
                  id="def-font-size"
                  type="number"
                  className="pc-input"
                  value={settings.storefront.defaultDesign?.typography?.fontSize ?? 14}
                  onChange={(e) =>
                    updateSection("storefront", {
                      defaultDesign: {
                        ...settings.storefront.defaultDesign,
                        typography: {
                          ...settings.storefront.defaultDesign?.typography,
                          fontSize: Number(e.target.value) || 14,
                        },
                      },
                    })
                  }
                />
              </div>
              <div className="pc-field">
                <label className="pc-label" htmlFor="def-btn-color">Default Button Color</label>
                <input
                  id="def-btn-color"
                  type="color"
                  className="pc-input"
                  style={{ height: 36, padding: 2 }}
                  value={settings.storefront.defaultDesign?.buttons?.backgroundColor || "#111827"}
                  onChange={(e) =>
                    updateSection("storefront", {
                      defaultDesign: {
                        ...settings.storefront.defaultDesign,
                        buttons: {
                          ...settings.storefront.defaultDesign?.buttons,
                          backgroundColor: e.target.value,
                        },
                      },
                    })
                  }
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === "cart" && (
          <div className="pc-card">
            <h3 style={{ margin: "0 0 14px", fontSize: 16 }}>Cart & Checkout Pricing Integration</h3>
            <div className="pc-field">
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={settings.cart.showCustomizationProperties !== false}
                  onChange={(e) =>
                    updateSection("cart", { showCustomizationProperties: e.target.checked })
                  }
                />
                Include customization selections as Shopify line-item properties
              </label>
            </div>
            <div className="pc-grid-2">
              <div className="pc-field">
                <label className="pc-label" htmlFor="cart-prefix">Cart Property Label Prefix</label>
                <input
                  id="cart-prefix"
                  className="pc-input"
                  placeholder="Optional e.g. Custom: "
                  value={settings.cart.propertyPrefix || ""}
                  onChange={(e) => updateSection("cart", { propertyPrefix: e.target.value })}
                />
              </div>
              <div className="pc-field">
                <label className="pc-label" htmlFor="cart-compat">Cart Integration Compatibility</label>
                <select
                  id="cart-compat"
                  className="pc-select"
                  value={settings.cart.cartCompatibilityMode || "standard"}
                  onChange={(e) => updateSection("cart", { cartCompatibilityMode: e.target.value })}
                >
                  <option value="standard">Standard + AJAX Cart Drawer (/cart/add.js)</option>
                  <option value="ajax_drawer">AJAX Cart Drawer Broadcast Events</option>
                  <option value="form_submit">Native Form Submission Fallback</option>
                </select>
              </div>
              <div className="pc-field">
                <label className="pc-label" htmlFor="price-mode">Customization Pricing Mode</label>
                <select
                  id="price-mode"
                  className="pc-select"
                  value={settings.cart.priceDisplayMode || "estimate_with_note"}
                  onChange={(e) => updateSection("cart", { priceDisplayMode: e.target.value })}
                >
                  <option value="estimate_with_note">
                    Display-Only Estimate (shown on product page &amp; line-item summary)
                  </option>
                  <option value="linked_variant">
                    Charge via Linked Shopify Add-On Variant in Cart &amp; Checkout
                  </option>
                  <option value="hide_zero">Hide $0.00 Customization Estimate</option>
                </select>
              </div>
              <div className="pc-field">
                <label className="pc-label" htmlFor="addon-var">Linked $1 Add-On Variant ID</label>
                <input
                  id="addon-var"
                  className="pc-input"
                  placeholder="gid://shopify/ProductVariant/..."
                  value={settings.cart.addonVariantId || ""}
                  onChange={(e) => updateSection("cart", { addonVariantId: e.target.value })}
                />
              </div>
            </div>
            <div
              style={{
                padding: 12,
                background: "#fff5ea",
                border: "1px solid #f0c27b",
                borderRadius: 8,
                fontSize: 13,
                marginTop: 8,
              }}
            >
              <strong>Shopify Pricing Transparency:</strong> Standard themes cannot override a variant&apos;s
              base checkout price directly. Create or link a $1.00 Shopify add-on variant below so our server
              calculates exact add-on units and adds them safely to the cart during checkout.
              <div style={{ marginTop: 10 }}>
                <button
                  type="button"
                  className="pc-btn"
                  onClick={handleCreateAddonProduct}
                  disabled={isCreatingAddon}
                >
                  {isCreatingAddon
                    ? "Creating Shopify Add-On Product..."
                    : "Create & Link $1.00 Add-On Product in Shopify"}
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "integration" && (
          <div className="pc-card" id="integration">
            <h3 style={{ margin: "0 0 12px", fontSize: 16 }}>Theme App Extension & Setup Diagnostics</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 14 }}>
              <div style={{ padding: 12, border: "1px solid var(--pc-border)", borderRadius: 8 }}>
                <strong>Active Theme Status:</strong>{" "}
                {themes?.scopeAvailable
                  ? themes.mainTheme
                    ? `${themes.mainTheme.name} (${themes.mainTheme.role})`
                    : "No themes found"
                  : "Theme list unavailable (optional read_themes scope not requested)"}
              </div>
              <div style={{ padding: 12, border: "1px solid var(--pc-border)", borderRadius: 8 }}>
                <strong>Extension Blocks Included:</strong>
                <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 13 }}>
                  <li><code>Product Custom Options</code> (App Block for Product Templates)</li>
                  <li><code>Options Global Loader</code> (App Embed Block for Quick-Buy &amp; Cart Drawer Sync)</li>
                </ul>
              </div>
            </div>
            <a href={themeEditorUrl} target="_blank" rel="noreferrer" className="pc-btn pc-btn-primary">
              Open Shopify Theme Editor ↗
            </a>
          </div>
        )}

        {activeTab === "advanced" && (
          <div className="pc-card">
            <h3 style={{ margin: "0 0 14px", fontSize: 16 }}>Advanced & Configuration Portability</h3>
            <div className="pc-grid-2">
              <div className="pc-field">
                <label className="pc-label" htmlFor="adv-ret">Analytics Retention (days)</label>
                <input
                  id="adv-ret"
                  type="number"
                  className="pc-input"
                  value={settings.advanced.dataRetentionDays ?? 365}
                  onChange={(e) =>
                    updateSection("advanced", { dataRetentionDays: Number(e.target.value) || 365 })
                  }
                />
              </div>
              <div className="pc-field">
                <label className="pc-label" htmlFor="adv-ttl">Storefront Cache TTL (seconds)</label>
                <input
                  id="adv-ttl"
                  type="number"
                  className="pc-input"
                  value={settings.advanced.cacheTtlSeconds ?? 60}
                  onChange={(e) =>
                    updateSection("advanced", { cacheTtlSeconds: Number(e.target.value) || 60 })
                  }
                />
              </div>
            </div>
            <div className="pc-field">
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={Boolean(settings.advanced.debugMode)}
                  onChange={(e) => updateSection("advanced", { debugMode: e.target.checked })}
                />
                Enable verbose storefront debug logging in browser console
              </label>
            </div>
            <div style={{ marginTop: 12 }}>
              <a href="/app/settings?export=1" className="pc-btn">
                Export Option Sets &amp; Settings (JSON)
              </a>
            </div>
          </div>
        )}

        {activeTab === "privacy" && (
          <div className="pc-card">
            <h3 style={{ margin: "0 0 14px", fontSize: 16 }}>Privacy & Data Handling</h3>
            <div className="pc-field">
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={settings.privacy.anonymizeAnalyticsIp !== false}
                  onChange={(e) =>
                    updateSection("privacy", { anonymizeAnalyticsIp: e.target.checked })
                  }
                />
                Hash storefront session identifiers (never store raw customer IPs)
              </label>
            </div>
            <div className="pc-field">
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={settings.privacy.cleanupOnUninstall !== false}
                  onChange={(e) =>
                    updateSection("privacy", { cleanupOnUninstall: e.target.checked })
                  }
                />
                Automatically disable option sets &amp; purge analytics on app uninstall
              </label>
            </div>
            <div className="pc-field" style={{ maxWidth: 300 }}>
              <label className="pc-label" htmlFor="priv-uploads">Customer Upload Retention (days)</label>
              <input
                id="priv-uploads"
                type="number"
                className="pc-input"
                value={settings.privacy.retainCustomerUploadsDays ?? 90}
                onChange={(e) =>
                  updateSection("privacy", {
                    retainCustomerUploadsDays: Number(e.target.value) || 90,
                  })
                }
              />
            </div>
          </div>
        )}
      </s-section>
    </s-page>
  );
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
