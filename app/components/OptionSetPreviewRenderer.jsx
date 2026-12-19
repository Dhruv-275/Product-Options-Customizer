import { useMemo, useState } from "react";
import { DEFAULT_DESIGN_SETTINGS } from "../constants/defaults.js";
import { getFieldTypeDefinition } from "../constants/fieldTypes.js";
import { evaluateConditions } from "../utils/conditions.js";
import { calculateOptionSetPrice, formatMoney } from "../utils/pricing.js";
import { sanitizeHtml } from "../utils/sanitize.js";
import { getTranslatedField, getTranslatedLabel } from "../utils/translations.js";
import { validateOptionSetSubmission } from "../utils/validation.js";

export function buildInitialPreviewValues(fields = []) {
  const values = {};
  for (const field of fields) {
    const key = field.fieldKey || field.id;
    if (field.type === "dimension") {
      values[key] = {
        width: field.defaultWidth ?? 10,
        height: field.defaultHeight ?? 20,
        depth: field.defaultDepth ?? 1,
        unit: field.unit || "cm",
      };
    } else if (field.type === "checkbox") {
      const defaults = (field.options || [])
        .filter((o) => o.isDefault)
        .map((o) => o.value);
      values[key] = defaults;
    } else if (Array.isArray(field.options) && field.options.length > 0) {
      const def = field.options.find((o) => o.isDefault);
      if (def) values[key] = def.value;
    } else if (field.type === "switch") {
      values[key] = Boolean(field.defaultValue);
    } else if (field.defaultValue !== undefined && field.defaultValue !== "") {
      values[key] = field.defaultValue;
    }
  }
  return values;
}

export default function OptionSetPreviewRenderer({
  optionSet,
  product = null,
  locale = "",
  device = "desktop",
  values: externalValues,
  onValuesChange,
  interactive = true,
}) {
  const [internalValues, setInternalValues] = useState(() =>
    buildInitialPreviewValues(optionSet?.fields || []),
  );
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [validationErrors, setValidationErrors] = useState({});
  const [submittedNote, setSubmittedNote] = useState("");
  const [searchTerms, setSearchTerms] = useState({});

  const values = externalValues ?? internalValues;
  const setValues = onValuesChange ?? setInternalValues;

  const design = useMemo(
    () => ({
      ...DEFAULT_DESIGN_SETTINGS,
      ...(optionSet?.designSettings || {}),
      layout: { ...DEFAULT_DESIGN_SETTINGS.layout, ...(optionSet?.designSettings?.layout || {}) },
      typography: { ...DEFAULT_DESIGN_SETTINGS.typography, ...(optionSet?.designSettings?.typography || {}) },
      colors: { ...DEFAULT_DESIGN_SETTINGS.colors, ...(optionSet?.designSettings?.colors || {}) },
      borders: { ...DEFAULT_DESIGN_SETTINGS.borders, ...(optionSet?.designSettings?.borders || {}) },
      swatches: { ...DEFAULT_DESIGN_SETTINGS.swatches, ...(optionSet?.designSettings?.swatches || {}) },
      buttons: { ...DEFAULT_DESIGN_SETTINGS.buttons, ...(optionSet?.designSettings?.buttons || {}) },
      display: { ...DEFAULT_DESIGN_SETTINGS.display, ...(optionSet?.designSettings?.display || {}) },
    }),
    [optionSet?.designSettings],
  );

  const translations = optionSet?.translations;
  const activeLocale = locale || translations?.defaultLanguage || "en";
  const basePrice = Number(product?.price ?? 100);
  const currencyCode =
    optionSet?.calculationSettings?.currencyCode || product?.currencyCode || "USD";

  const priceCalc = useMemo(
    () =>
      calculateOptionSetPrice({
        optionSet,
        values,
        baseProductPrice: basePrice,
        productQuantity: 1,
      }),
    [optionSet, values, basePrice],
  );

  const updateFieldValue = (key, val) => {
    if (!interactive) return;
    setSubmittedNote("");
    setValues((prev) => ({ ...(prev || {}), [key]: val }));
    setValidationErrors((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  };

  const handleSimulatedAddToCart = () => {
    const reqErr = getTranslatedLabel(
      translations,
      "requiredFieldError",
      activeLocale,
      "This field is required.",
    );
    const res = validateOptionSetSubmission(optionSet, values, reqErr);
    setValidationErrors(res.errors);
    if (res.valid) {
      setSubmittedNote(
        `Valid customization ready for cart (${Object.keys(values).length} fields captured).`,
      );
    } else {
      setSubmittedNote("");
    }
  };

  const fields = useMemo(
    () => (Array.isArray(optionSet?.fields) ? optionSet.fields : []),
    [optionSet?.fields],
  );
  const groups = Array.isArray(optionSet?.groups) ? optionSet.groups : [];
  const groupMap = new Map(groups.map((g) => [g.id, g]));

  // Selected options summary pills for storefront clarity
  const selectedSummary = useMemo(() => {
    const list = [];
    for (const f of fields) {
      const def = getFieldTypeDefinition(f.type);
      if (!def || def.isStatic || f.type === "hidden") continue;
      if (!evaluateConditions(f.conditions, values)) continue;
      const key = f.fieldKey || f.id;
      const v = values[key];
      if (v === undefined || v === null || v === "" || v === false) continue;
      if (Array.isArray(v) && v.length === 0) continue;
      const formatted =
        typeof v === "object" && !Array.isArray(v)
          ? `${v.width || 0}×${v.height || 0}${v.depth ? `×${v.depth}` : ""} ${v.unit || ""}`
          : Array.isArray(v)
            ? v.join(", ")
            : v === true
              ? f.onLabel || "Yes"
              : String(v);
      list.push({ key, label: f.label || key, value: formatted });
    }
    return list;
  }, [fields, values]);

  // Personalization live overlay extraction
  const personalization = optionSet?.personalizationSettings || {};
  const previewText = useMemo(() => {
    if (!personalization.enabled) return "";
    const textField = fields.find(
      (f) =>
        (f.type === "text" || f.type === "textarea") &&
        values[f.fieldKey || f.id],
    );
    return textField ? String(values[textField.fieldKey || textField.id]) : "";
  }, [personalization.enabled, fields, values]);

  const previewFont = useMemo(() => {
    const fontField = fields.find((f) => f.type === "font_picker" && values[f.fieldKey || f.id]);
    return fontField
      ? String(values[fontField.fieldKey || fontField.id])
      : personalization.defaultFont || "inherit";
  }, [fields, values, personalization.defaultFont]);

  const previewColor = useMemo(() => {
    const colField = fields.find((f) => f.type === "color_picker" && values[f.fieldKey || f.id]);
    return colField ? String(values[colField.fieldKey || colField.id]) : "#111827";
  }, [fields, values]);

  const inputStyle = {
    width: "100%",
    boxSizing: "border-box",
    height: design.borders.inputHeight,
    borderRadius: design.borders.radius,
    border: `${design.borders.width}px ${design.borders.style} ${design.colors.border}`,
    padding: "6px 10px",
    fontSize: design.typography.fontSize,
    fontFamily: design.typography.fontFamily,
    color: design.colors.text,
    background: design.colors.background,
  };

  const renderField = (rawField) => {
    const field = getTranslatedField(rawField, translations, activeLocale);
    const key = field.fieldKey || field.id;
    const def = getFieldTypeDefinition(field.type);

    if (!evaluateConditions(field.conditions, values)) return null;
    if (field.hidden || field.type === "hidden") return null;

    const val = values[key];
    const error = validationErrors[key];
    const reqMark = field.required ? design.display.requiredIndicator || "*" : "";
    const swatchRadius =
      design.swatches.shape === "circle"
        ? "50%"
        : design.swatches.shape === "rounded"
          ? "8px"
          : "2px";
    const swatchSize = Number(field.swatchSize || design.swatches.size || 36);

    if (field.type === "heading") {
      const Tag = ["h2", "h3", "h4"].includes(field.headingLevel) ? field.headingLevel : "h3";
      return (
        <Tag
          key={field.id}
          style={{
            margin: "4px 0",
            fontSize: Number(design.typography.labelSize) + 4,
            color: design.colors.primary,
          }}
        >
          {field.label}
        </Tag>
      );
    }
    if (field.type === "paragraph") {
      return (
        <p
          key={field.id}
          style={{
            margin: "2px 0",
            fontSize: design.typography.fontSize,
            color: design.colors.secondary,
            lineHeight: 1.5,
          }}
        >
          {field.content || field.label}
        </p>
      );
    }
    if (field.type === "description") {
      return (
        <div
          key={field.id}
          style={{
            padding: "10px 12px",
            borderRadius: design.borders.radius,
            background: "#f3f4f6",
            borderLeft: `3px solid ${design.colors.selected}`,
            fontSize: design.typography.descriptionSize,
            color: design.colors.text,
          }}
        >
          {field.label && <strong style={{ display: "block", marginBottom: 2 }}>{field.label}</strong>}
          <span>{field.content}</span>
        </div>
      );
    }
    if (field.type === "divider") {
      return (
        <hr
          key={field.id}
          style={{
            border: "none",
            borderTop: `1px solid ${design.colors.border}`,
            marginTop: field.marginTop ?? 10,
            marginBottom: field.marginBottom ?? 10,
          }}
        />
      );
    }
    if (field.type === "html") {
      return (
        <div
          key={field.id}
          style={{ fontSize: design.typography.fontSize, color: design.colors.text }}
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(field.htmlContent || "") }}
        />
      );
    }

    const filteredOptions = (field.options || []).filter((opt) => {
      if (!field.searchable || !searchTerms[key]) return true;
      return String(opt.label).toLowerCase().includes(searchTerms[key].toLowerCase());
    });

    return (
      <div
        key={field.id}
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 6,
          width: design.layout.fieldWidth || "100%",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: design.typography.labelSize,
            fontWeight: design.typography.fontWeight,
            color: design.colors.text,
          }}
        >
          <span>
            {field.label}{" "}
            {reqMark && <span style={{ color: design.colors.error }}>{reqMark}</span>}
          </span>
          {field.pricing?.enabled && Number(field.pricing.amount) > 0 && (
            <span style={{ fontSize: 11.5, color: design.colors.selected, fontWeight: 600 }}>
              +{formatMoney(field.pricing.amount, currencyCode)} ({field.pricing.mode.replace(/_/g, " ")})
            </span>
          )}
        </div>

        {design.display.showDescriptions && field.description && (
          <div style={{ fontSize: design.typography.descriptionSize, color: design.colors.secondary }}>
            {field.description}
          </div>
        )}

        {(field.type === "text" || field.type === "email" || field.type === "phone" || field.type === "url") && (
          <div>
            <input
              type={field.type === "email" ? "email" : field.type === "url" ? "url" : "text"}
              style={inputStyle}
              placeholder={field.placeholder || ""}
              value={val ?? ""}
              maxLength={field.maxLength || undefined}
              onChange={(e) => updateFieldValue(key, e.target.value)}
            />
            {field.showCharCounter && field.maxLength && (
              <div style={{ fontSize: 11, color: design.colors.secondary, textAlign: "right", marginTop: 2 }}>
                {String(val || "").length}/{field.maxLength}
              </div>
            )}
          </div>
        )}

        {field.type === "textarea" && (
          <div>
            <textarea
              rows={field.rows || 3}
              style={{ ...inputStyle, height: "auto", padding: "8px 10px" }}
              placeholder={field.placeholder || ""}
              value={val ?? ""}
              maxLength={field.maxLength || undefined}
              onChange={(e) => updateFieldValue(key, e.target.value)}
            />
            {field.showCharCounter && field.maxLength && (
              <div style={{ fontSize: 11, color: design.colors.secondary, textAlign: "right" }}>
                {String(val || "").length}/{field.maxLength}
              </div>
            )}
          </div>
        )}

        {field.type === "number" && (
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {field.prefix && <span style={{ fontSize: 13 }}>{field.prefix}</span>}
            <input
              type="number"
              style={inputStyle}
              min={field.minValue ?? undefined}
              max={field.maxValue ?? undefined}
              step={field.step ?? 1}
              placeholder={field.placeholder || "0"}
              value={val ?? ""}
              onChange={(e) => updateFieldValue(key, e.target.value)}
            />
            {field.suffix && <span style={{ fontSize: 13 }}>{field.suffix}</span>}
          </div>
        )}

        {field.type === "quantity_selector" && (
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <button
              type="button"
              className="pc-btn pc-btn-sm"
              onClick={() =>
                updateFieldValue(
                  key,
                  Math.max(Number(field.minValue ?? 0), (Number(val ?? field.defaultValue ?? 1) || 0) - (Number(field.step) || 1)),
                )
              }
            >
              −
            </button>
            <strong style={{ minWidth: 28, textAlign: "center" }}>
              {val ?? field.defaultValue ?? 1}
            </strong>
            <button
              type="button"
              className="pc-btn pc-btn-sm"
              onClick={() =>
                updateFieldValue(
                  key,
                  Math.min(Number(field.maxValue ?? 999), (Number(val ?? field.defaultValue ?? 1) || 0) + (Number(field.step) || 1)),
                )
              }
            >
              +
            </button>
          </div>
        )}

        {field.type === "range" && (
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <input
              type="range"
              style={{ flex: 1 }}
              min={field.minValue ?? 0}
              max={field.maxValue ?? 100}
              step={field.step ?? 1}
              value={Number(val ?? field.defaultValue ?? 50)}
              onChange={(e) => updateFieldValue(key, Number(e.target.value))}
            />
            <span style={{ fontSize: 13, fontWeight: 600, minWidth: 52 }}>
              {field.prefix || ""}{val ?? field.defaultValue ?? 50}{field.suffix || ""}
            </span>
          </div>
        )}

        {field.type === "dimension" && (
          <div style={{ display: "grid", gridTemplateColumns: field.showDepth ? "1fr 1fr 1fr 78px" : "1fr 1fr 78px", gap: 8 }}>
            <div>
              <div style={{ fontSize: 11, color: design.colors.secondary, marginBottom: 2 }}>{field.widthLabel || "Width"}</div>
              <input
                type="number"
                style={inputStyle}
                value={val?.width ?? ""}
                onChange={(e) =>
                  updateFieldValue(key, {
                    ...(val || {}),
                    width: e.target.value,
                    unit: val?.unit || field.unit || "cm",
                  })
                }
              />
            </div>
            <div>
              <div style={{ fontSize: 11, color: design.colors.secondary, marginBottom: 2 }}>{field.heightLabel || "Height"}</div>
              <input
                type="number"
                style={inputStyle}
                value={val?.height ?? ""}
                onChange={(e) =>
                  updateFieldValue(key, {
                    ...(val || {}),
                    height: e.target.value,
                    unit: val?.unit || field.unit || "cm",
                  })
                }
              />
            </div>
            {field.showDepth && (
              <div>
                <div style={{ fontSize: 11, color: design.colors.secondary, marginBottom: 2 }}>{field.depthLabel || "Depth"}</div>
                <input
                  type="number"
                  style={inputStyle}
                  value={val?.depth ?? ""}
                  onChange={(e) =>
                    updateFieldValue(key, {
                      ...(val || {}),
                      depth: e.target.value,
                      unit: val?.unit || field.unit || "cm",
                    })
                  }
                />
              </div>
            )}
            <div>
              <div style={{ fontSize: 11, color: design.colors.secondary, marginBottom: 2 }}>Unit</div>
              <select
                style={inputStyle}
                value={val?.unit || field.unit || "cm"}
                onChange={(e) => updateFieldValue(key, { ...(val || {}), unit: e.target.value })}
              >
                {(field.allowedUnits || ["cm", "mm", "in", "ft", "m"]).map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        {(field.type === "dropdown" ||
          field.type === "dropdown_thumbnail" ||
          field.type === "color_dropdown" ||
          field.type === "font_picker") && (
          <div>
            {field.searchable && (
              <input
                type="search"
                style={{ ...inputStyle, marginBottom: 6, height: 32 }}
                placeholder="Search options..."
                value={searchTerms[key] || ""}
                onChange={(e) => setSearchTerms((prev) => ({ ...prev, [key]: e.target.value }))}
              />
            )}
            <select
              style={{
                ...inputStyle,
                fontFamily: field.type === "font_picker" && val ? val : inputStyle.fontFamily,
              }}
              value={val ?? ""}
              onChange={(e) => updateFieldValue(key, e.target.value)}
            >
              <option value="">{field.placeholder || "Choose an option..."}</option>
              {filteredOptions.map((opt) => (
                <option key={opt.id || opt.value} value={opt.value}>
                  {opt.label}
                  {Number(opt.price) > 0 ? ` (+${formatMoney(opt.price, currencyCode)})` : ""}
                </option>
              ))}
            </select>
            {field.type === "font_picker" && val && (
              <div
                style={{
                  marginTop: 6,
                  padding: "8px 10px",
                  border: `1px dashed ${design.colors.border}`,
                  borderRadius: design.borders.radius,
                  fontFamily: val,
                  fontSize: 16,
                }}
              >
                Sample Font Preview: Abc 123
              </div>
            )}
          </div>
        )}

        {field.type === "radio" && (
          <div
            style={{
              display: "flex",
              flexDirection: field.layout === "horizontal" ? "row" : "column",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            {(field.options || []).map((opt) => (
              <label key={opt.id || opt.value} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: design.typography.fontSize }}>
                <input
                  type="radio"
                  name={`prev_${key}`}
                  checked={val === opt.value}
                  onChange={() => updateFieldValue(key, opt.value)}
                />
                <span>{opt.label}</span>
                {Number(opt.price) > 0 && (
                  <span style={{ fontSize: 12, color: design.colors.selected }}>
                    +{formatMoney(opt.price, currencyCode)}
                  </span>
                )}
              </label>
            ))}
          </div>
        )}

        {field.type === "checkbox" && (
          <div
            style={{
              display: "flex",
              flexDirection: field.layout === "horizontal" ? "row" : "column",
              flexWrap: "wrap",
              gap: 8,
            }}
          >
            {(field.options || []).map((opt) => {
              const selectedArr = Array.isArray(val) ? val : [];
              const checked = selectedArr.includes(opt.value);
              return (
                <label key={opt.id || opt.value} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: design.typography.fontSize }}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      const next = e.target.checked
                        ? [...selectedArr, opt.value]
                        : selectedArr.filter((v) => v !== opt.value);
                      updateFieldValue(key, next);
                    }}
                  />
                  <span>{opt.label}</span>
                  {Number(opt.price) > 0 && (
                    <span style={{ fontSize: 12, color: design.colors.selected }}>
                      +{formatMoney(opt.price, currencyCode)}
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        )}

        {field.type === "switch" && (
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={Boolean(val)}
              onChange={(e) => updateFieldValue(key, e.target.checked)}
            />
            <span style={{ fontSize: design.typography.fontSize }}>
              {val ? field.onLabel || "Yes" : field.offLabel || "No"}
            </span>
          </label>
        )}

        {(field.type === "color_swatch" || field.type === "image_swatch") && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {(field.options || []).map((opt) => {
              const isSelected = val === opt.value;
              return (
                <button
                  key={opt.id || opt.value}
                  type="button"
                  title={
                    design.display.showTooltips
                      ? `${opt.label}${Number(opt.price) > 0 ? ` (+${formatMoney(opt.price, currencyCode)})` : ""}`
                      : undefined
                  }
                  onClick={() => updateFieldValue(key, opt.value)}
                  style={{
                    width: swatchSize,
                    height: swatchSize,
                    borderRadius: swatchRadius,
                    border: isSelected
                      ? `2px solid ${design.colors.selected}`
                      : `1px solid ${design.colors.border}`,
                    outline: isSelected ? `2px solid ${design.colors.selected}` : "none",
                    outlineOffset: 2,
                    padding: 0,
                    cursor: "pointer",
                    overflow: "hidden",
                    background: opt.color || "#e5e7eb",
                  }}
                >
                  {field.type === "image_swatch" && opt.imageUrl ? (
                    <img
                      src={opt.imageUrl}
                      alt={opt.label}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        )}

        {(field.type === "button_selection" || field.type === "product_selector") && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {(field.options || []).map((opt) => {
              const selectedArr = Array.isArray(val) ? val : val ? [val] : [];
              const isSelected = selectedArr.includes(opt.value);
              return (
                <button
                  key={opt.id || opt.value}
                  type="button"
                  onClick={() => {
                    if (field.allowMultiple) {
                      const next = isSelected
                        ? selectedArr.filter((v) => v !== opt.value)
                        : [...selectedArr, opt.value];
                      updateFieldValue(key, next);
                    } else {
                      updateFieldValue(key, opt.value);
                    }
                  }}
                  style={{
                    padding: "7px 13px",
                    borderRadius: design.buttons.borderRadius,
                    border: `1px solid ${isSelected ? design.colors.selected : design.colors.border}`,
                    background: isSelected ? design.colors.selected : design.colors.background,
                    color: isSelected ? "#ffffff" : design.colors.text,
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  {opt.imageUrl && (
                    <img
                      src={opt.imageUrl}
                      alt={opt.label}
                      style={{ width: 20, height: 20, borderRadius: 4, objectFit: "cover" }}
                    />
                  )}
                  <span>{opt.label}</span>
                  {Number(opt.price) > 0 && (
                    <span style={{ opacity: 0.85, fontSize: 11 }}>
                      +{formatMoney(opt.price, currencyCode)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {(field.type === "image_upload" ||
          field.type === "file_upload" ||
          field.type === "multi_file_upload") && (
          <div
            style={{
              padding: 14,
              border: `1px dashed ${design.colors.border}`,
              borderRadius: design.borders.radius,
              background: "#fafbfc",
              textAlign: "center",
              fontSize: 12.5,
              color: design.colors.secondary,
            }}
          >
            <div>{field.uploadInstructions || "Drop files here or click to browse"}</div>
            <input
              type="file"
              multiple={field.type === "multi_file_upload"}
              style={{ marginTop: 8, fontSize: 12, maxWidth: "100%" }}
              onChange={(e) => {
                const names = Array.from(e.target.files || []).map((f) => f.name);
                updateFieldValue(key, field.type === "multi_file_upload" ? names : names[0] || "");
              }}
            />
            {val && (
              <div style={{ marginTop: 6, color: design.colors.text, fontWeight: 600 }}>
                Selected: {Array.isArray(val) ? val.join(", ") : val}
              </div>
            )}
          </div>
        )}

        {field.type === "date" && (
          <input
            type="date"
            style={inputStyle}
            min={field.minDate || undefined}
            max={field.maxDate || undefined}
            value={val ?? ""}
            onChange={(e) => updateFieldValue(key, e.target.value)}
          />
        )}

        {field.type === "time" && (
          <input
            type="time"
            style={inputStyle}
            min={field.minTime || undefined}
            max={field.maxTime || undefined}
            value={val ?? ""}
            onChange={(e) => updateFieldValue(key, e.target.value)}
          />
        )}

        {field.type === "datetime" && (
          <input
            type="datetime-local"
            style={inputStyle}
            value={val ?? ""}
            onChange={(e) => updateFieldValue(key, e.target.value)}
          />
        )}

        {field.type === "color_picker" && (
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <input
              type="color"
              value={val || "#2563eb"}
              onChange={(e) => updateFieldValue(key, e.target.value)}
              style={{ width: 44, height: 36, border: "none", background: "transparent" }}
            />
            <input
              type="text"
              style={{ ...inputStyle, maxWidth: 140 }}
              value={val || "#2563eb"}
              onChange={(e) => updateFieldValue(key, e.target.value)}
            />
          </div>
        )}

        {field.helpText && (
          <div style={{ fontSize: 11.5, color: design.colors.secondary }}>{field.helpText}</div>
        )}
        {error && (
          <div style={{ fontSize: 12, color: design.colors.error, fontWeight: 600 }}>{error}</div>
        )}
        {!def && <div style={{ fontSize: 11, color: design.colors.error }}>Unsupported field: {field.type}</div>}
      </div>
    );
  };

  const ungroupedFields = fields.filter((f) => !f.groupId || !groupMap.has(f.groupId));
  const containerGridStyle =
    design.layout.mode === "grid"
      ? {
          display: "grid",
          gridTemplateColumns: `repeat(${design.layout.columns || 2}, minmax(0, 1fr))`,
          gap: design.layout.fieldSpacing,
        }
      : design.layout.mode === "horizontal"
        ? { display: "flex", flexWrap: "wrap", gap: design.layout.fieldSpacing }
        : { display: "flex", flexDirection: "column", gap: design.layout.fieldSpacing };

  const fallbackImg = optionSet?.templateSlug
    ? `/images/templates/${optionSet.templateSlug}.jpg`
    : "/images/templates/custom-t-shirt.jpg";
  const productImage = product?.imageUrl || fallbackImg;
  const isStacked = device === "mobile" || device === "tablet";

  return (
    <div style={{ fontFamily: design.typography.fontFamily, color: design.colors.text }}>
      {/* Storefront Preview Browser Chrome */}
      <div className="pc-storefront-chrome">
        <div className="pc-storefront-dots">
          <span />
          <span />
          <span />
        </div>
        <span>storefront-preview / products / {product?.handle || "custom-product"}</span>
        <span className="pc-badge pc-badge-disabled" style={{ fontSize: 10 }}>
          {device.toUpperCase()}
        </span>
      </div>

      <div className="pc-storefront-body">
        <div className={`pc-storefront-product-layout ${isStacked ? "is-stacked" : ""}`}>
          {/* Left Column: Realistic Product Photo */}
          <div>
            <div className="pc-storefront-gallery">
              <img
                src={productImage}
                alt={product?.title || "Product preview"}
                style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
              />
              {personalization.enabled && personalization.showLivePreviewOverlay && previewText && (
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    display: "flex",
                    alignItems: "center",
                    justifyContent:
                      personalization.defaultAlignment === "left"
                        ? "flex-start"
                        : personalization.defaultAlignment === "right"
                          ? "flex-end"
                          : "center",
                    padding: 12,
                    background: "rgba(255,255,255,0.22)",
                    fontFamily: previewFont,
                    color: previewColor,
                    fontWeight: 700,
                    fontSize: 15,
                    textAlign: personalization.defaultAlignment || "center",
                    wordBreak: "break-word",
                    textShadow: "0 1px 4px rgba(255,255,255,0.8)",
                  }}
                >
                  {previewText}
                </div>
              )}
            </div>
            {personalization.enabled && personalization.instructions && (
              <div style={{ fontSize: 11.5, color: design.colors.secondary, marginTop: 8 }}>
                {personalization.instructions}
              </div>
            )}
          </div>

          {/* Right Column: Product Title, Price, Customization Fields, Summary & ATC */}
          <div style={{ minWidth: 0 }}>
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: design.colors.secondary }}>
                Custom Collection
              </div>
              <h2 style={{ margin: "4px 0 6px", fontSize: 20, fontWeight: 700, lineHeight: 1.25 }}>
                {product?.title || "Sample Storefront Product"}
              </h2>
              <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
                <span style={{ fontSize: 18, fontWeight: 700 }}>
                  {formatMoney(basePrice, currencyCode)}
                </span>
                {priceCalc.addOnPerUnit > 0 && (
                  <span className="pc-badge pc-badge-info">
                    +{formatMoney(priceCalc.addOnPerUnit, currencyCode)} customization
                  </span>
                )}
              </div>
            </div>

            {/* Option Groups & Fields */}
            <div style={{ display: "flex", flexDirection: "column", gap: design.layout.sectionSpacing }}>
              {groups.map((grp) => {
                if (!evaluateConditions(grp.conditions, values)) return null;
                const grpFields = fields.filter((f) => f.groupId === grp.id);
                const isCollapsed = Boolean(collapsedGroups[grp.id]);
                return (
                  <div
                    key={grp.id}
                    style={{
                      border: `1px solid ${design.colors.border}`,
                      borderRadius: design.borders.radius,
                      padding: 12,
                      background: design.colors.background,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedGroups((prev) => ({ ...prev, [grp.id]: !prev[grp.id] }))
                      }
                      style={{
                        width: "100%",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        background: "transparent",
                        border: "none",
                        padding: 0,
                        cursor: "pointer",
                        fontWeight: 700,
                        fontSize: 14,
                        color: design.colors.primary,
                      }}
                    >
                      <span>
                        {grp.name} {grp.requiredGroup ? "*" : ""}
                      </span>
                      <span>{isCollapsed ? "▸" : "▾"}</span>
                    </button>
                    {!isCollapsed && (
                      <div style={{ ...containerGridStyle, marginTop: 12 }}>
                        {grpFields.map((f) => renderField(f))}
                      </div>
                    )}
                  </div>
                );
              })}

              {ungroupedFields.length > 0 && (
                <div style={containerGridStyle}>{ungroupedFields.map((f) => renderField(f))}</div>
              )}
            </div>

            {/* Selected Options Chips */}
            {selectedSummary.length > 0 && (
              <div
                style={{
                  marginTop: 14,
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 6,
                }}
              >
                {selectedSummary.map((item) => (
                  <span
                    key={item.key}
                    style={{
                      fontSize: 11.5,
                      padding: "3px 8px",
                      borderRadius: 6,
                      background: "#f3f4f6",
                      color: "#374151",
                    }}
                  >
                    <strong>{item.label}:</strong> {item.value}
                  </span>
                ))}
              </div>
            )}

            {/* Pricing Summary */}
            {optionSet?.calculationSettings?.enabled !== false && (
              <div
                style={{
                  marginTop: 14,
                  padding: 12,
                  borderRadius: design.borders.radius,
                  background: "#f8f9fa",
                  border: `1px solid ${design.colors.border}`,
                  fontSize: 13,
                }}
              >
                {optionSet?.calculationSettings?.showPriceBreakdown !== false &&
                  priceCalc.breakdown.length > 0 && (
                    <div style={{ marginBottom: 8, display: "flex", flexDirection: "column", gap: 4 }}>
                      {priceCalc.breakdown.map((item, i) => (
                        <div key={`${item.fieldKey}_${i}`} style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5 }}>
                          <span style={{ color: design.colors.secondary }}>
                            {item.label} ({item.detail})
                          </span>
                          <span>+{formatMoney(item.amount, currencyCode)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
                  <span>
                    {optionSet?.calculationSettings?.pricingMode === "linked_variant"
                      ? getTranslatedLabel(translations, "addOnAppliedLabel", activeLocale, "Customization add-on (applied in cart)")
                      : getTranslatedLabel(translations, "addOnEstimateLabel", activeLocale, "Estimated customization total")}
                  </span>
                  <span>+{formatMoney(priceCalc.addOnPerUnit, currencyCode)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4, fontSize: 12.5, color: design.colors.secondary }}>
                  <span>{getTranslatedLabel(translations, "totalEstimateLabel", activeLocale, "Estimated product + customization total")}</span>
                  <strong style={{ color: design.colors.text }}>{formatMoney(priceCalc.estimatedTotal, currencyCode)}</strong>
                </div>
              </div>
            )}

            {interactive && (
              <div style={{ marginTop: 14 }}>
                <button
                  type="button"
                  onClick={handleSimulatedAddToCart}
                  style={{
                    width: "100%",
                    padding: "12px 16px",
                    borderRadius: design.buttons.borderRadius,
                    background: design.buttons.backgroundColor,
                    color: design.buttons.textColor,
                    border: "none",
                    fontWeight: 700,
                    fontSize: 14,
                    cursor: "pointer",
                  }}
                >
                  Test Add to Cart ({formatMoney(priceCalc.estimatedTotal, currencyCode)})
                </button>
                {submittedNote && (
                  <div style={{ marginTop: 8, fontSize: 12, color: "#007f5f", fontWeight: 600 }}>
                    ✓ {submittedNote}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
