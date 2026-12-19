import { useEffect, useMemo, useState } from "react";
import { redirect, useFetcher, useLoaderData, useNavigate } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { TEMPLATE_CATEGORIES } from "../constants/templates.js";
import { getFieldTypeDefinition } from "../constants/fieldTypes.js";
import {
  getTemplateCategoryCounts,
  listTemplates,
} from "../services/templateService.server";
import {
  createOptionSet,
  createOptionSetFromTemplate,
} from "../services/optionSetService.server";
import { ArrowLeftIcon, EyeIcon, PlusIcon, SparkleIcon } from "../components/Icons.jsx";
import OptionSetPreviewRenderer from "../components/OptionSetPreviewRenderer.jsx";

const CATEGORY_COLORS = {
  "All Categories": "#1f2124",
  "Stickers & Labels": "#e11d48",
  "Print & Banners": "#2563eb",
  "Apparel & Merchandise": "#0f766e",
  "Jewelry & Accessories": "#d97706",
  "Personalized Gifts": "#9333ea",
  "Food & Bakery": "#ea580c",
  "Wallpaper & Wall Coverings": "#059669",
  "Flooring & Area": "#7c3aed",
  "Blinds & Curtains": "#0284c7",
  Furniture: "#92400e",
  "Cut to Size": "#4f46e5",
  "Feature Starters": "#db2777",
  Other: "#64748b",
};

const FIELD_TYPE_FILTERS = [
  { id: "text", label: "Text", types: ["text", "textarea", "email", "phone", "url"] },
  { id: "upload", label: "Upload", types: ["image_upload", "file_upload", "multi_file_upload"] },
  { id: "swatch", label: "Swatch", types: ["color_swatch", "image_swatch"] },
  { id: "buttons", label: "Buttons", types: ["button_selection"] },
  { id: "dropdown", label: "Dropdown", types: ["dropdown", "dropdown_thumbnail", "color_dropdown"] },
  { id: "radio", label: "Radio", types: ["radio"] },
  { id: "checkbox", label: "Checkbox", types: ["checkbox"] },
  { id: "switch", label: "Switch", types: ["switch"] },
  { id: "date", label: "Date", types: ["date", "time", "datetime"] },
  { id: "number", label: "Number", types: ["number", "range"] },
  { id: "dimension", label: "Dimension", types: ["dimension"] },
  { id: "quantity", label: "Quantity", types: ["quantity_selector"] },
  { id: "font", label: "Font", types: ["font_picker"] },
  { id: "color_picker", label: "Color picker", types: ["color_picker"] },
];

const SHORT_FIELD_LABELS = {
  text: "Text",
  textarea: "Text area",
  number: "Number",
  range: "Slider",
  dimension: "Dimension",
  checkbox: "Checkbox",
  dropdown: "Dropdown",
  dropdown_thumbnail: "Dropdown",
  color_dropdown: "Color list",
  radio: "Radio",
  switch: "Switch",
  font_picker: "Font",
  color_swatch: "Swatch",
  image_swatch: "Image swatch",
  button_selection: "Buttons",
  image_upload: "Upload",
  file_upload: "Upload",
  multi_file_upload: "Multi-upload",
  date: "Date",
  time: "Time",
  datetime: "Date & Time",
  product_selector: "Products",
  quantity_selector: "Quantity",
  color_picker: "Color picker",
  email: "Email",
  phone: "Phone",
  url: "URL",
};

export const loader = async ({ request }) => {
  await authenticate.admin(request);
  const url = new URL(request.url);
  const search = url.searchParams.get("search") || "";
  const category = url.searchParams.get("category") || "All Categories";
  const sort = url.searchParams.get("sort") || "popular";

  const [templates, categoryCounts] = await Promise.all([
    listTemplates({ search, category, sort }),
    getTemplateCategoryCounts(),
  ]);

  return {
    templates,
    categories: TEMPLATE_CATEGORIES,
    categoryCounts,
    filters: { search, category, sort },
  };
};

export const action = async ({ request }) => {
  const { session } = await authenticate.admin(request);
  const body = await request.json().catch(() => ({}));

  if (body.intent === "scratch") {
    const created = await createOptionSet(session.shop, {
      name: body.name || "Untitled Option Set",
      fields: [],
      groups: [],
    });
    return redirect(`/app/option-sets/${created.id}`);
  }

  if (body.intent === "use_template" && body.slug) {
    const created = await createOptionSetFromTemplate(session.shop, body.slug);
    return redirect(`/app/option-sets/${created.id}`);
  }

  return Response.json({ ok: false, error: "Invalid template action" }, { status: 400 });
};

function getTemplateFieldTags(fieldConfiguration = []) {
  const seen = new Set();
  const labels = [];
  for (const field of fieldConfiguration) {
    const def = getFieldTypeDefinition(field.type);
    if (def?.isStatic) continue;
    const tag = SHORT_FIELD_LABELS[field.type] || def?.label || field.type;
    if (!seen.has(tag)) {
      seen.add(tag);
      labels.push(tag);
    }
  }
  return labels;
}

export default function TemplatesLibraryPage() {
  const { templates, categories, categoryCounts, filters } = useLoaderData();
  const fetcher = useFetcher();
  const navigate = useNavigate();

  const [search, setSearch] = useState(filters.search);
  const [viewMode, setViewMode] = useState("grid");
  const [selectedFieldFilters, setSelectedFieldFilters] = useState([]);
  const [matchAllFields, setMatchAllFields] = useState(true);
  const [previewTpl, setPreviewTpl] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (search !== filters.search) {
        const params = new URLSearchParams();
        if (search.trim()) params.set("search", search.trim());
        params.set("category", filters.category);
        params.set("sort", filters.sort);
        navigate(`/app/option-sets/templates?${params.toString()}`);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [search, filters.search, filters.category, filters.sort, navigate]);

  const updateFilter = (patch) => {
    const params = new URLSearchParams();
    const s = patch.search ?? search;
    const c = patch.category ?? filters.category;
    const so = patch.sort ?? filters.sort;
    if (s.trim()) params.set("search", s.trim());
    params.set("category", c);
    params.set("sort", so);
    navigate(`/app/option-sets/templates?${params.toString()}`);
  };

  const toggleFieldFilter = (filterId) => {
    setSelectedFieldFilters((prev) =>
      prev.includes(filterId) ? prev.filter((id) => id !== filterId) : [...prev, filterId],
    );
  };

  const filteredTemplates = useMemo(() => {
    if (selectedFieldFilters.length === 0) return templates;
    return templates.filter((tpl) => {
      const tplTypes = new Set((tpl.fieldConfiguration || []).map((f) => f.type));
      const checkGroup = (filterId) => {
        const def = FIELD_TYPE_FILTERS.find((g) => g.id === filterId);
        return def ? def.types.some((t) => tplTypes.has(t)) : false;
      };
      return matchAllFields
        ? selectedFieldFilters.every(checkGroup)
        : selectedFieldFilters.some(checkGroup);
    });
  }, [templates, selectedFieldFilters, matchAllFields]);

  const recommendedTemplates = useMemo(
    () => filteredTemplates.filter((t) => t.recommended).slice(0, 3),
    [filteredTemplates],
  );

  const showRecommendedRow =
    filters.category === "All Categories" &&
    !filters.search &&
    selectedFieldFilters.length === 0 &&
    recommendedTemplates.length > 0;

  const handleScratch = () => {
    fetcher.submit(JSON.stringify({ intent: "scratch" }), {
      method: "POST",
      encType: "application/json",
    });
  };

  const handleUseTemplate = (slug) => {
    fetcher.submit(JSON.stringify({ intent: "use_template", slug }), {
      method: "POST",
      encType: "application/json",
    });
  };

  const isWorking = fetcher.state !== "idle";

  const renderTemplateCard = (tpl) => {
    const tags = getTemplateFieldTags(tpl.fieldConfiguration);
    const visibleTags = tags.slice(0, 3);
    const extraCount = Math.max(0, tags.length - 3);
    const fieldCount = tpl.fieldConfiguration?.length || 0;

    return (
      <article
        key={tpl.slug}
        className={`pc-tpl-card ${viewMode === "list" ? "is-list" : ""}`}
      >
        <div className="pc-tpl-media">
          <img
            src={tpl.thumbnail || `/images/templates/${tpl.slug}.jpg`}
            alt={tpl.name}
            loading="lazy"
          />
          {tpl.popular ? (
            <span className="pc-tpl-overlay-badge">
              <SparkleIcon size={12} /> Popular
            </span>
          ) : tpl.recommended ? (
            <span className="pc-tpl-overlay-badge">Recommended</span>
          ) : null}
          <span className="pc-tpl-overlay-count">
            {fieldCount} {fieldCount === 1 ? "field" : "fields"}
          </span>
        </div>

        <div className="pc-tpl-body">
          <div>
            <h3 className="pc-tpl-title">{tpl.name}</h3>
            <div className="pc-tpl-subtitle">{tpl.category}</div>
          </div>

          <p className="pc-tpl-desc">{tpl.description}</p>

          {visibleTags.length > 0 && (
            <div className="pc-tpl-tags">
              {visibleTags.map((tag) => (
                <span key={tag} className="pc-tpl-tag">
                  {tag}
                </span>
              ))}
              {extraCount > 0 && <span className="pc-tpl-tag">+{extraCount}</span>}
            </div>
          )}

          <div className="pc-tpl-actions">
            <button
              type="button"
              className="pc-btn pc-btn-sm"
              onClick={() => setPreviewTpl(tpl)}
            >
              <EyeIcon size={14} /> Preview
            </button>
            <button
              type="button"
              className="pc-btn pc-btn-sm pc-btn-primary"
              disabled={isWorking}
              onClick={() => handleUseTemplate(tpl.slug)}
            >
              Use Template
            </button>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="pc-tpl-page">
      {/* Page Header */}
      <div className="pc-tpl-header">
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <button
            type="button"
            className="pc-back-btn"
            onClick={() => navigate("/app/option-sets")}
          >
            <ArrowLeftIcon size={15} /> Option Sets
          </button>
          <div>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: "-0.01em" }}>
              Template Library
            </h1>
            <div className="pc-help">
              Choose a ready-made product customization template or start with a blank option set
            </div>
          </div>
        </div>

        <button
          type="button"
          className="pc-btn pc-btn-primary"
          onClick={handleScratch}
          disabled={isWorking}
        >
          <PlusIcon size={15} /> Start from Scratch
        </button>
      </div>

      <div className="pc-tpl-layout">
        {/* Left Sidebar: Categories + Field Types */}
        <aside className="pc-tpl-sidebar" aria-label="Template filters">
          <div className="pc-tpl-sidebar-card">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "2px 6px 8px",
                fontSize: 12,
                fontWeight: 700,
                color: "var(--pc-text)",
              }}
            >
              <span>Category</span>
              <span className="pc-help">{categories.length - 1}</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              {categories.map((cat) => {
                const count = categoryCounts?.[cat] ?? 0;
                const active = filters.category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    className={`pc-tpl-cat-btn ${active ? "is-active" : ""}`}
                    onClick={() => updateFilter({ category: cat })}
                  >
                    <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                      <span
                        className="pc-tpl-cat-dot"
                        style={{
                          background: active ? "#ffffff" : CATEGORY_COLORS[cat] || "#64748b",
                        }}
                      />
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {cat}
                      </span>
                    </span>
                    <span className="pc-tpl-cat-count">{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pc-tpl-sidebar-card">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 6,
              }}
            >
              <strong style={{ fontSize: 12.5 }}>Field types</strong>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <button
                  type="button"
                  className="pc-btn pc-btn-ghost pc-btn-sm"
                  style={{ padding: "2px 6px", fontSize: 11 }}
                  onClick={() => setMatchAllFields((m) => !m)}
                >
                  {matchAllFields ? "match all" : "match any"}
                </button>
                {selectedFieldFilters.length > 0 && (
                  <button
                    type="button"
                    className="pc-btn pc-btn-ghost pc-btn-sm"
                    style={{ padding: "2px 6px", fontSize: 11, color: "var(--pc-accent)" }}
                    onClick={() => setSelectedFieldFilters([])}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="pc-tpl-chip-grid">
              {FIELD_TYPE_FILTERS.map((f) => {
                const isSelected = selectedFieldFilters.includes(f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    className={`pc-tpl-filter-chip ${isSelected ? "is-active" : ""}`}
                    onClick={() => toggleFieldFilter(f.id)}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <main style={{ minWidth: 0 }}>
          {/* Recommended Banner */}
          <div className="pc-tpl-recommended-banner">
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 9,
                  background: "#e8f0fe",
                  color: "#1d4ed8",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <SparkleIcon size={18} />
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700 }}>Recommended for your store</div>
                <div className="pc-help">
                  Pre-built templates with real pricing rules, swatches, and conditional logic — fully editable after creation.
                </div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {["Apparel & Merchandise", "Personalized Gifts", "Stickers & Labels"].map((quickCat) => (
                <button
                  key={quickCat}
                  type="button"
                  className="pc-btn pc-btn-sm"
                  onClick={() => updateFilter({ category: quickCat })}
                >
                  {quickCat}
                </button>
              ))}
            </div>
          </div>

          {/* Search & Sort Toolbar */}
          <div className="pc-tpl-toolbar">
            <input
              type="search"
              className="pc-input"
              style={{ flex: 1, minWidth: 220, maxWidth: 420 }}
              placeholder="Search templates (e.g. T-shirt, Engraving, Sticker)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              <span className="pc-help">
                {filteredTemplates.length} {filteredTemplates.length === 1 ? "template" : "templates"}
              </span>
              <select
                className="pc-select"
                style={{ width: 185 }}
                value={filters.sort}
                onChange={(e) => updateFilter({ sort: e.target.value })}
                aria-label="Sort templates"
              >
                <option value="popular">Popular First</option>
                <option value="recommended">Recommended First</option>
                <option value="name_asc">Name (A → Z)</option>
                <option value="fields_desc">Most Fields</option>
              </select>
              <div className="pc-segmented">
                <button
                  type="button"
                  className={`pc-seg-btn ${viewMode === "grid" ? "is-active" : ""}`}
                  onClick={() => setViewMode("grid")}
                >
                  Grid
                </button>
                <button
                  type="button"
                  className={`pc-seg-btn ${viewMode === "list" ? "is-active" : ""}`}
                  onClick={() => setViewMode("list")}
                >
                  List
                </button>
              </div>
            </div>
          </div>

          {/* Recommended Highlights Section */}
          {showRecommendedRow && (
            <section style={{ marginBottom: 22 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>Top Picks to Get Started</h2>
                <span className="pc-help">Most installed patterns</span>
              </div>
              <div className="pc-tpl-grid">
                {recommendedTemplates.map((tpl) => renderTemplateCard(tpl))}
              </div>
            </section>
          )}

          {/* All Matching Templates */}
          <section>
            {showRecommendedRow && (
              <h2 style={{ margin: "0 0 10px", fontSize: 15, fontWeight: 700 }}>
                All Templates ({filteredTemplates.length})
              </h2>
            )}

            {filteredTemplates.length === 0 ? (
              <div className="pc-card" style={{ textAlign: "center", padding: "40px 20px" }}>
                <h3 style={{ margin: "0 0 6px", fontSize: 16 }}>No matching templates found</h3>
                <p className="pc-help" style={{ marginBottom: 16 }}>
                  Try clearing your search or field filters, or start from scratch with a blank option set.
                </p>
                <div style={{ display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="pc-btn"
                    onClick={() => {
                      setSearch("");
                      setSelectedFieldFilters([]);
                      updateFilter({ search: "", category: "All Categories" });
                    }}
                  >
                    Reset Filters
                  </button>
                  <button
                    type="button"
                    className="pc-btn pc-btn-primary"
                    onClick={handleScratch}
                  >
                    Start from Scratch
                  </button>
                </div>
              </div>
            ) : (
              <div className={viewMode === "list" ? "pc-tpl-list" : "pc-tpl-grid"}>
                {filteredTemplates.map((tpl) => renderTemplateCard(tpl))}
              </div>
            )}
          </section>
        </main>
      </div>

      {/* Template Live Preview Modal */}
      {previewTpl && (
        <div className="pc-modal-backdrop" role="dialog" aria-modal="true" aria-label="Template Preview">
          <div className="pc-modal" style={{ width: "min(860px, 100%)" }}>
            <div
              style={{
                padding: "14px 18px",
                borderBottom: "1px solid var(--pc-border)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <img
                  src={previewTpl.thumbnail || `/images/templates/${previewTpl.slug}.jpg`}
                  alt={previewTpl.name}
                  style={{ width: 48, height: 36, objectFit: "cover", borderRadius: 6 }}
                />
                <div>
                  <h3 style={{ margin: 0, fontSize: 16 }}>{previewTpl.name}</h3>
                  <div className="pc-help">
                    {previewTpl.category} · {previewTpl.fieldConfiguration?.length || 0} fields
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="pc-btn pc-btn-sm" onClick={() => setPreviewTpl(null)}>
                  Close
                </button>
                <button
                  type="button"
                  className="pc-btn pc-btn-sm pc-btn-primary"
                  disabled={isWorking}
                  onClick={() => handleUseTemplate(previewTpl.slug)}
                >
                  Use Template
                </button>
              </div>
            </div>
            <div style={{ padding: 20, overflowY: "auto", background: "#f7f8fa" }}>
              <OptionSetPreviewRenderer
                optionSet={{
                  name: previewTpl.name,
                  fields: previewTpl.fieldConfiguration,
                  groups: previewTpl.groupConfiguration,
                  designSettings: previewTpl.designConfiguration,
                  personalizationSettings: previewTpl.personalizationConfiguration,
                  calculationSettings: previewTpl.defaultPricingConfiguration,
                }}
                product={{
                  title: previewTpl.name,
                  price: 49.0,
                  imageUrl: previewTpl.thumbnail || `/images/templates/${previewTpl.slug}.jpg`,
                }}
              />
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
