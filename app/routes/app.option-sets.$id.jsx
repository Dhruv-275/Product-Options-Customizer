import { useEffect, useMemo, useState } from "react";
import { useFetcher, useLoaderData, useNavigate, useSearchParams } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { getEnvConfig } from "../config.server";
import {
  getOptionSetById,
  publishOptionSet,
  rollbackOptionSet,
  updateOptionSet,
  updateOptionSetStatus,
} from "../services/optionSetService.server";
import { fetchProducts } from "../services/shopifyGraphql.server";
import {
  ArrowLeftIcon,
  CalculateIcon,
  DesignIcon,
  DesktopIcon,
  LanguageIcon,
  MobileIcon,
  OptionsIcon,
  PersonalizeIcon,
  ProductsIcon,
  RedoIcon,
  TabletIcon,
  UndoIcon,
} from "../components/Icons.jsx";
import OptionsTab from "../components/editor/OptionsTab.jsx";
import ProductsTab from "../components/editor/ProductsTab.jsx";
import DesignTab from "../components/editor/DesignTab.jsx";
import PersonalizeTab from "../components/editor/PersonalizeTab.jsx";
import CalculateTab from "../components/editor/CalculateTab.jsx";
import LanguageTab from "../components/editor/LanguageTab.jsx";
import OptionSetPreviewRenderer, {
  buildInitialPreviewValues,
} from "../components/OptionSetPreviewRenderer.jsx";

export const loader = async ({ request, params }) => {
  const { admin, session } = await authenticate.admin(request);
  const optionSet = await getOptionSetById(session.shop, params.id);
  if (!optionSet) {
    throw new Response("Option set not found", { status: 404 });
  }

  let catalogProducts = [];
  try {
    const res = await fetchProducts(admin, { first: 15 });
    catalogProducts = res.items || [];
  } catch {
    catalogProducts = [];
  }

  return {
    shop: session.shop,
    optionSet,
    catalogProducts,
    proxyBasePath: getEnvConfig().proxyBasePath,
  };
};

export const action = async ({ request, params }) => {
  const { admin, session } = await authenticate.admin(request);
  const body = await request.json().catch(() => ({}));
  const intent = body.intent;

  try {
    if (intent === "save_draft") {
      const updated = await updateOptionSet(session.shop, params.id, body.payload || {});
      return Response.json({
        ok: true,
        intent,
        message: `Draft saved (v${updated.draftVersion})`,
        optionSet: updated,
      });
    }

    if (intent === "publish") {
      if (body.payload) {
        await updateOptionSet(session.shop, params.id, body.payload);
      }
      const { optionSet, syncResult } = await publishOptionSet(session.shop, params.id, admin);
      return Response.json({
        ok: true,
        intent,
        message: `Published "${optionSet.name}" (v${optionSet.publishedVersion})`,
        optionSet,
        syncResult,
      });
    }

    if (intent === "disable" || intent === "draft") {
      const updated = await updateOptionSetStatus(
        session.shop,
        params.id,
        intent === "disable" ? "disabled" : "draft",
        admin,
      );
      return Response.json({
        ok: true,
        intent,
        message: `Option set status changed to ${updated.status}`,
        optionSet: updated,
      });
    }

    if (intent === "rollback") {
      const updated = await rollbackOptionSet(session.shop, params.id, body.version, admin);
      return Response.json({
        ok: true,
        intent,
        message: `Rolled back to snapshot from v${body.version}`,
        optionSet: updated,
      });
    }

    return Response.json({ ok: false, error: "Unsupported editor action" }, { status: 400 });
  } catch (err) {
    return Response.json(
      {
        ok: false,
        error: err.message,
        validationErrors: err.validationErrors || [],
      },
      { status: 400 },
    );
  }
};

const SIDEBAR_TABS = [
  { id: "options", label: "Options", Icon: OptionsIcon },
  { id: "products", label: "Products", Icon: ProductsIcon },
  { id: "design", label: "Design", Icon: DesignIcon },
  { id: "personalize", label: "Personalize", Icon: PersonalizeIcon },
  { id: "calculate", label: "Calculate", Icon: CalculateIcon },
  { id: "language", label: "Language", Icon: LanguageIcon },
];

export default function VisualEditorPage() {
  const { shop, optionSet: initialOptionSet, catalogProducts, proxyBasePath } = useLoaderData();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const fetcher = useFetcher();
  const shopify = useAppBridge();

  const initialTab = searchParams.get("tab") || "options";
  const [activeTab, setActiveTab] = useState(
    SIDEBAR_TABS.some((t) => t.id === initialTab) ? initialTab : "options",
  );

  const [optionSet, setOptionSet] = useState(initialOptionSet);
  const [historyPast, setHistoryPast] = useState([]);
  const [historyFuture, setHistoryFuture] = useState([]);
  const [dirty, setDirty] = useState(false);
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);
  const [pendingLeaveAfterSave, setPendingLeaveAfterSave] = useState(false);

  // Live Preview Controls
  const [device, setDevice] = useState("desktop"); // desktop | tablet | mobile
  const [zoom, setZoom] = useState(1);
  const [mobilePane, setMobilePane] = useState("config"); // config | preview
  const [previewLocale, setPreviewLocale] = useState(
    initialOptionSet.translations?.defaultLanguage || "en",
  );
  const [selectedProductId, setSelectedProductId] = useState(
    initialOptionSet.productAssignments?.[0]?.id || catalogProducts[0]?.id || "",
  );
  const [previewValues, setPreviewValues] = useState(() =>
    buildInitialPreviewValues(initialOptionSet.fields || []),
  );
  const [publishBanner, setPublishBanner] = useState(null);
  const [errorBanner, setErrorBanner] = useState(null);

  const navigateBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/app/option-sets");
    }
  };

  useEffect(() => {
    if (fetcher.data?.ok) {
      if (fetcher.data.optionSet) {
        setOptionSet(fetcher.data.optionSet);
      }
      setDirty(false);
      setErrorBanner(null);
      if (fetcher.data.intent === "publish") {
        setPublishBanner({
          version: fetcher.data.optionSet?.publishedVersion,
          synced: fetcher.data.syncResult?.synced,
        });
      }
      if (fetcher.data.message) {
        shopify.toast.show(fetcher.data.message);
      }
      if (pendingLeaveAfterSave) {
        setPendingLeaveAfterSave(false);
        setShowUnsavedDialog(false);
        if (typeof window !== "undefined" && window.history.length > 1) {
          navigate(-1);
        } else {
          navigate("/app/option-sets");
        }
      }
    } else if (fetcher.data?.error) {
      setPendingLeaveAfterSave(false);
      setErrorBanner({
        message: fetcher.data.error,
        details: fetcher.data.validationErrors || [],
      });
      shopify.toast.show(fetcher.data.error, { isError: true });
    }
  }, [fetcher.data, shopify, pendingLeaveAfterSave, navigate]);

  // Browser navigation warning when unsaved changes exist
  useEffect(() => {
    if (!dirty || typeof window === "undefined") return;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [dirty]);

  const applyOptionSetChange = (patch) => {
    setHistoryPast((prev) => [...prev.slice(-24), optionSet]);
    setHistoryFuture([]);
    setOptionSet((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  };

  const handleUndo = () => {
    if (historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1];
    setHistoryPast((prev) => prev.slice(0, -1));
    setHistoryFuture((prev) => [optionSet, ...prev]);
    setOptionSet(previous);
    setDirty(true);
  };

  const handleRedo = () => {
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    setHistoryFuture((prev) => prev.slice(1));
    setHistoryPast((prev) => [...prev, optionSet]);
    setOptionSet(next);
    setDirty(true);
  };

  const buildSerializablePayload = () => ({
    name: optionSet.name,
    description: optionSet.description,
    priority: optionSet.priority,
    fields: optionSet.fields,
    groups: optionSet.groups,
    assignmentMode: optionSet.assignmentMode,
    productAssignments: optionSet.productAssignments,
    collectionAssignments: optionSet.collectionAssignments,
    excludedProducts: optionSet.excludedProducts,
    excludedCollections: optionSet.excludedCollections,
    designSettings: optionSet.designSettings,
    personalizationSettings: optionSet.personalizationSettings,
    calculationSettings: optionSet.calculationSettings,
    translations: optionSet.translations,
  });

  const handleSaveDraft = () => {
    fetcher.submit(
      JSON.stringify({ intent: "save_draft", payload: buildSerializablePayload() }),
      { method: "POST", encType: "application/json" },
    );
  };

  const handlePublish = () => {
    fetcher.submit(
      JSON.stringify({ intent: "publish", payload: buildSerializablePayload() }),
      { method: "POST", encType: "application/json" },
    );
  };

  const handleStatusChange = (intent) => {
    fetcher.submit(JSON.stringify({ intent }), {
      method: "POST",
      encType: "application/json",
    });
  };

  const handleRollback = (version) => {
    if (!version) return;
    fetcher.submit(JSON.stringify({ intent: "rollback", version }), {
      method: "POST",
      encType: "application/json",
    });
  };

  const handleBackClick = () => {
    if (dirty) {
      setShowUnsavedDialog(true);
      return;
    }
    navigateBack();
  };

  const previewProduct = useMemo(() => {
    return (
      catalogProducts.find((p) => p.id === selectedProductId) ||
      optionSet.productAssignments?.[0] ||
      catalogProducts[0] ||
      null
    );
  }, [catalogProducts, selectedProductId, optionSet.productAssignments]);

  const storefrontProductUrl = previewProduct?.handle
    ? `https://${shop}/products/${previewProduct.handle}`
    : `https://${shop}`;
  const themeEditorUrl = `https://${shop}/admin/themes/current/editor?template=product`;

  const deviceWidth = device === "mobile" ? "360px" : device === "tablet" ? "480px" : "min(100%, 780px)";
  const isBusy = fetcher.state !== "idle";
  const supportedLocales = optionSet.translations?.supportedLanguages || ["en"];

  return (
    <div className="pc-editor-viewport">
      {/* Error / Publish Banners */}
      {errorBanner && (
        <div
          style={{
            padding: "10px 14px",
            marginBottom: 10,
            borderRadius: 8,
            background: "var(--pc-critical-bg)",
            border: "1px solid #f3b5ac",
            color: "var(--pc-critical)",
            fontSize: 13,
          }}
        >
          <strong>Cannot complete action: {errorBanner.message}</strong>
          {errorBanner.details?.length > 1 && (
            <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
              {errorBanner.details.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {publishBanner && (
        <div
          style={{
            padding: "10px 14px",
            marginBottom: 10,
            borderRadius: 8,
            background: "var(--pc-success-bg)",
            border: "1px solid #9bd1b9",
            fontSize: 13,
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
          }}
        >
          <div>
            <strong>Published v{publishBanner.version} successfully!</strong>{" "}
            {publishBanner.synced
              ? "Storefront metafield synced."
              : "Served live via App Proxy."}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <a href={storefrontProductUrl} target="_blank" rel="noreferrer" className="pc-btn pc-btn-sm">
              Preview Storefront ↗
            </a>
            <a href={themeEditorUrl} target="_blank" rel="noreferrer" className="pc-btn pc-btn-sm">
              Activate in Theme Editor ↗
            </a>
          </div>
        </div>
      )}

      <div className="pc-editor-shell">
        {/* Top Bar */}
        <div className="pc-editor-topbar">
          <div className="pc-editor-topbar-left">
            <button
              type="button"
              className="pc-back-btn"
              onClick={handleBackClick}
              aria-label="Go back"
            >
              <ArrowLeftIcon size={15} /> Back
            </button>
            <strong style={{ fontSize: 15, fontWeight: 700 }}>{optionSet.name}</strong>
            <span className={`pc-badge pc-badge-${optionSet.status}`}>
              {optionSet.status}
            </span>
            <span className="pc-help">
              Draft v{optionSet.draftVersion || 1}
              {optionSet.publishedVersion ? ` · Published v${optionSet.publishedVersion}` : " · Never published"}
            </span>
            {dirty && <span className="pc-badge pc-badge-draft">Unsaved</span>}
          </div>

          <div className="pc-editor-topbar-actions">
            <button
              type="button"
              className="pc-btn pc-btn-sm"
              onClick={handleUndo}
              disabled={historyPast.length === 0}
              title="Undo"
            >
              <UndoIcon size={14} /> Undo
            </button>
            <button
              type="button"
              className="pc-btn pc-btn-sm"
              onClick={handleRedo}
              disabled={historyFuture.length === 0}
              title="Redo"
            >
              <RedoIcon size={14} /> Redo
            </button>

            {optionSet.versionHistory?.length > 0 && (
              <select
                className="pc-select"
                style={{ width: 145, padding: "4px 8px", fontSize: 12 }}
                defaultValue=""
                aria-label="Rollback published version"
                onChange={(e) => {
                  if (e.target.value) handleRollback(Number(e.target.value));
                }}
              >
                <option value="" disabled>
                  Rollback version...
                </option>
                {optionSet.versionHistory.map((vh) => (
                  <option key={vh.version} value={vh.version}>
                    Restore v{vh.version}
                  </option>
                ))}
              </select>
            )}

            {optionSet.status === "active" && (
              <button
                type="button"
                className="pc-btn pc-btn-sm"
                disabled={isBusy}
                onClick={() => handleStatusChange("disable")}
              >
                Disable
              </button>
            )}

            <button
              type="button"
              className="pc-btn"
              disabled={isBusy}
              onClick={handleSaveDraft}
            >
              {isBusy ? "Saving..." : "Save Draft"}
            </button>
            <button
              type="button"
              className="pc-btn pc-btn-primary"
              disabled={isBusy}
              onClick={handlePublish}
            >
              {isBusy ? "Publishing..." : "Publish"}
            </button>
          </div>
        </div>

        {/* Mobile Configuration / Preview Switcher */}
        <div className="pc-editor-mobile-switch">
          <button
            type="button"
            className={`pc-btn pc-btn-sm ${mobilePane === "config" ? "pc-btn-primary" : ""}`}
            style={{ flex: 1 }}
            onClick={() => setMobilePane("config")}
          >
            Configuration
          </button>
          <button
            type="button"
            className={`pc-btn pc-btn-sm ${mobilePane === "preview" ? "pc-btn-primary" : ""}`}
            style={{ flex: 1 }}
            onClick={() => setMobilePane("preview")}
          >
            Live Preview
          </button>
        </div>

        {/* 3-Pane Workspace */}
        <div className="pc-editor-grid">
          {/* LEFT SIDEBAR */}
          <aside className="pc-editor-sidebar" aria-label="Editor sections">
            {SIDEBAR_TABS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                className={`pc-sidebar-tab ${activeTab === id ? "is-active" : ""}`}
                onClick={() => {
                  setActiveTab(id);
                  setMobilePane("config");
                }}
              >
                <Icon size={16} />
                <span>{label}</span>
              </button>
            ))}
          </aside>

          {/* MIDDLE CONFIGURATION PANEL */}
          <main className={`pc-editor-config ${mobilePane === "preview" ? "is-mobile-hidden" : ""}`}>
            {activeTab === "options" && (
              <OptionsTab optionSet={optionSet} onUpdate={applyOptionSetChange} />
            )}
            {activeTab === "products" && (
              <ProductsTab optionSet={optionSet} onUpdate={applyOptionSetChange} />
            )}
            {activeTab === "design" && (
              <DesignTab optionSet={optionSet} onUpdate={applyOptionSetChange} />
            )}
            {activeTab === "personalize" && (
              <PersonalizeTab optionSet={optionSet} onUpdate={applyOptionSetChange} />
            )}
            {activeTab === "calculate" && (
              <CalculateTab
                optionSet={optionSet}
                onUpdate={applyOptionSetChange}
                proxyBasePath={proxyBasePath}
              />
            )}
            {activeTab === "language" && (
              <LanguageTab
                optionSet={optionSet}
                onUpdate={applyOptionSetChange}
                previewLocale={previewLocale}
                onPreviewLocaleChange={setPreviewLocale}
              />
            )}
          </main>

          {/* RIGHT LIVE PREVIEW PANEL */}
          <section
            className={`pc-editor-preview ${mobilePane === "config" ? "is-mobile-hidden" : ""}`}
            aria-label="Live Storefront Preview"
          >
            <div className="pc-preview-toolbar">
              <div className="pc-segmented">
                <button
                  type="button"
                  className={`pc-seg-btn ${device === "desktop" ? "is-active" : ""}`}
                  onClick={() => setDevice("desktop")}
                >
                  <DesktopIcon size={14} /> Desktop
                </button>
                <button
                  type="button"
                  className={`pc-seg-btn ${device === "tablet" ? "is-active" : ""}`}
                  onClick={() => setDevice("tablet")}
                >
                  <TabletIcon size={14} /> Tablet
                </button>
                <button
                  type="button"
                  className={`pc-seg-btn ${device === "mobile" ? "is-active" : ""}`}
                  onClick={() => setDevice("mobile")}
                >
                  <MobileIcon size={14} /> Mobile
                </button>
              </div>

              <div style={{ display: "flex", gap: 4, alignItems: "center", flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="pc-btn pc-btn-sm"
                  onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.1).toFixed(2))))}
                  title="Zoom Out"
                >
                  −
                </button>
                <span style={{ fontSize: 11.5, fontWeight: 600, minWidth: 38, textAlign: "center" }}>
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  className="pc-btn pc-btn-sm"
                  onClick={() => setZoom((z) => Math.min(1.3, Number((z + 0.1).toFixed(2))))}
                  title="Zoom In"
                >
                  +
                </button>
                <button
                  type="button"
                  className="pc-btn pc-btn-sm"
                  onClick={() => {
                    setDevice("desktop");
                    setZoom(1);
                  }}
                >
                  Fit
                </button>
                <button
                  type="button"
                  className="pc-btn pc-btn-sm"
                  onClick={() => setZoom(1)}
                >
                  Reset Zoom
                </button>
                <button
                  type="button"
                  className="pc-btn pc-btn-sm"
                  onClick={() => setPreviewValues(buildInitialPreviewValues(optionSet.fields || []))}
                >
                  Reset
                </button>
              </div>
            </div>

            {/* Preview Product & Locale Selector */}
            <div
              style={{
                padding: "8px 14px",
                background: "#fafbfb",
                borderBottom: "1px solid var(--pc-border)",
                display: "flex",
                gap: 8,
                alignItems: "center",
              }}
            >
              <select
                className="pc-select"
                style={{ fontSize: 12, padding: "5px 8px", flex: 1 }}
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                aria-label="Select preview product"
              >
                <option value="">Sample Product ($100.00)</option>
                {catalogProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} (${Number(p.price || 0).toFixed(2)})
                  </option>
                ))}
              </select>
              {supportedLocales.length > 1 && (
                <select
                  className="pc-select"
                  style={{ width: 90, fontSize: 12, padding: "5px 8px" }}
                  value={previewLocale}
                  onChange={(e) => setPreviewLocale(e.target.value)}
                  aria-label="Preview language"
                >
                  {supportedLocales.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc.toUpperCase()}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Preview Device Frame */}
            <div className="pc-preview-canvas">
              <div
                className="pc-preview-device"
                style={{
                  width: deviceWidth,
                  transform: `scale(${zoom})`,
                }}
              >
                <OptionSetPreviewRenderer
                  optionSet={optionSet}
                  product={previewProduct}
                  locale={previewLocale}
                  device={device}
                  values={previewValues}
                  onValuesChange={setPreviewValues}
                />
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Unsaved Changes Confirmation Dialog */}
      {showUnsavedDialog && (
        <div className="pc-modal-backdrop" role="dialog" aria-modal="true" aria-label="Unsaved changes">
          <div className="pc-modal" style={{ maxWidth: 460 }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--pc-border)" }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>Unsaved changes</h3>
            </div>
            <div style={{ padding: "16px 20px", fontSize: 13.5, color: "var(--pc-text-subdued)", lineHeight: 1.5 }}>
              You have unsaved edits in <strong>{optionSet.name}</strong>. Would you like to save your draft before leaving?
            </div>
            <div
              style={{
                padding: "12px 20px",
                borderTop: "1px solid var(--pc-border)",
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                className="pc-btn"
                onClick={() => setShowUnsavedDialog(false)}
              >
                Stay
              </button>
              <button
                type="button"
                className="pc-btn pc-btn-danger"
                onClick={() => {
                  setShowUnsavedDialog(false);
                  setDirty(false);
                  navigateBack();
                }}
              >
                Discard &amp; Leave
              </button>
              <button
                type="button"
                className="pc-btn pc-btn-primary"
                disabled={isBusy}
                onClick={() => {
                  setPendingLeaveAfterSave(true);
                  handleSaveDraft();
                }}
              >
                Save Draft &amp; Leave
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
