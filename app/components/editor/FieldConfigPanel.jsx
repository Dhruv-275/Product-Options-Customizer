import { getFieldTypeDefinition } from "../../constants/fieldTypes.js";

const PRICING_MODES_BY_TYPE = {
  text: [
    { value: "fixed", label: "Fixed add-on price" },
    { value: "percentage", label: "Percentage of product price" },
    { value: "per_character", label: "Per character" },
  ],
  textarea: [
    { value: "fixed", label: "Fixed add-on price" },
    { value: "percentage", label: "Percentage of product price" },
    { value: "per_character", label: "Per character" },
  ],
  number: [
    { value: "per_unit", label: "Per unit (value × amount)" },
    { value: "fixed", label: "Fixed add-on price" },
    { value: "percentage", label: "Percentage of product price" },
  ],
  range: [
    { value: "per_unit", label: "Per unit (value × amount)" },
    { value: "fixed", label: "Fixed add-on price" },
  ],
  quantity_selector: [
    { value: "quantity", label: "Quantity × amount" },
    { value: "per_unit", label: "Per unit" },
  ],
  dimension: [
    { value: "area", label: "Area-based (Width × Height × rate)" },
    { value: "width_x_height", label: "Width × Height × rate" },
    { value: "volume", label: "Volume-based (W × H × D × rate)" },
    { value: "fixed", label: "Fixed surcharge" },
    { value: "percentage", label: "Percentage of product price" },
  ],
  multi_file_upload: [
    { value: "fixed", label: "Fixed upload fee" },
    { value: "per_selection", label: "Per uploaded file" },
  ],
};

export default function FieldConfigPanel({ field, allFields = [], groups = [], onChange }) {
  const def = getFieldTypeDefinition(field.type);
  if (!def) return null;

  const update = (patch) => onChange({ ...field, ...patch });

  const updatePricing = (patch) =>
    update({ pricing: { enabled: false, mode: "fixed", amount: 0, ...(field.pricing || {}), ...patch } });

  const updateOption = (index, patch) => {
    const next = [...(field.options || [])];
    next[index] = { ...next[index], ...patch };
    update({ options: next });
  };

  const addOptionChoice = () => {
    const next = [...(field.options || [])];
    const num = next.length + 1;
    next.push({
      id: `opt_${Date.now()}_${num}`,
      label: `Option ${num}`,
      value: `Option ${num}`,
      price: 0,
      priceType: "fixed",
      color: "#2563eb",
      imageUrl: "",
      isDefault: false,
    });
    update({ options: next });
  };

  const removeOptionChoice = (index) => {
    const next = (field.options || []).filter((_, i) => i !== index);
    update({ options: next });
  };

  const otherFields = allFields.filter((f) => f.id !== field.id && !getFieldTypeDefinition(f.type)?.isStatic);
  const pricingModes = PRICING_MODES_BY_TYPE[field.type] || [
    { value: "fixed", label: "Fixed add-on price" },
    { value: "percentage", label: "Percentage of product price" },
  ];

  const isTextLike = ["text", "textarea", "email", "phone", "url"].includes(field.type);
  const isNumericLike = ["number", "range", "quantity_selector"].includes(field.type);
  const isUploadLike = ["image_upload", "file_upload", "multi_file_upload"].includes(field.type);
  const isDateLike = ["date", "time", "datetime"].includes(field.type);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, paddingTop: 10 }}>
      {/* Basic Settings */}
      <div className="pc-grid-2">
        <label className="pc-field">
          <span className="pc-label">Field Label *</span>
          <input
            className="pc-input"
            value={field.label || ""}
            onChange={(e) => update({ label: e.target.value })}
          />
        </label>
        <label className="pc-field">
          <span className="pc-label">Unique Field Key</span>
          <input
            className="pc-input"
            value={field.fieldKey || field.id}
            onChange={(e) => update({ fieldKey: e.target.value.replace(/\s+/g, "_") })}
          />
        </label>
      </div>

      {groups.length > 0 && (
        <label className="pc-field">
          <span className="pc-label">Option Group</span>
          <select
            className="pc-select"
            value={field.groupId || ""}
            onChange={(e) => update({ groupId: e.target.value || null })}
          >
            <option value="">None (Ungrouped)</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {!def.isStatic && field.type !== "hidden" && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={Boolean(field.required)}
              onChange={(e) => update({ required: e.target.checked })}
            />
            Required field
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={Boolean(field.hidden)}
              onChange={(e) => update({ hidden: e.target.checked })}
            />
            Hide field on storefront
          </label>
        </div>
      )}

      {/* Static Field Config */}
      {field.type === "heading" && (
        <label className="pc-field">
          <span className="pc-label">Heading Level</span>
          <select
            className="pc-select"
            value={field.headingLevel || "h3"}
            onChange={(e) => update({ headingLevel: e.target.value })}
          >
            <option value="h2">H2</option>
            <option value="h3">H3</option>
            <option value="h4">H4</option>
          </select>
        </label>
      )}

      {(field.type === "paragraph" || field.type === "description") && (
        <label className="pc-field">
          <span className="pc-label">Text Content</span>
          <textarea
            className="pc-textarea"
            rows={3}
            value={field.content || ""}
            onChange={(e) => update({ content: e.target.value })}
          />
        </label>
      )}

      {field.type === "html" && (
        <label className="pc-field">
          <span className="pc-label">HTML Content (strictly sanitized)</span>
          <textarea
            className="pc-textarea"
            rows={4}
            value={field.htmlContent || ""}
            onChange={(e) => update({ htmlContent: e.target.value })}
          />
          <span className="pc-help">Scripts, iframes, and inline event handlers are stripped automatically.</span>
        </label>
      )}

      {/* Common Input Details */}
      {!def.isStatic && field.type !== "hidden" && (
        <div className="pc-grid-2">
          <label className="pc-field">
            <span className="pc-label">Placeholder</span>
            <input
              className="pc-input"
              value={field.placeholder || ""}
              onChange={(e) => update({ placeholder: e.target.value })}
            />
          </label>
          <label className="pc-field">
            <span className="pc-label">Help Text</span>
            <input
              className="pc-input"
              value={field.helpText || ""}
              onChange={(e) => update({ helpText: e.target.value })}
            />
          </label>
          <label className="pc-field">
            <span className="pc-label">Description</span>
            <input
              className="pc-input"
              value={field.description || ""}
              onChange={(e) => update({ description: e.target.value })}
            />
          </label>
          <label className="pc-field">
            <span className="pc-label">Custom Error Message</span>
            <input
              className="pc-input"
              value={field.errorMessage || ""}
              onChange={(e) => update({ errorMessage: e.target.value })}
            />
          </label>
        </div>
      )}

      {field.type === "hidden" && (
        <label className="pc-field">
          <span className="pc-label">Hidden Property Value</span>
          <input
            className="pc-input"
            value={field.defaultValue || ""}
            onChange={(e) => update({ defaultValue: e.target.value })}
          />
        </label>
      )}

      {/* Text-specific settings */}
      {isTextLike && (
        <div className="pc-grid-3">
          <label className="pc-field">
            <span className="pc-label">Default Value</span>
            <input
              className="pc-input"
              value={field.defaultValue || ""}
              onChange={(e) => update({ defaultValue: e.target.value })}
            />
          </label>
          {(field.type === "text" || field.type === "textarea") && (
            <>
              <label className="pc-field">
                <span className="pc-label">Min Length</span>
                <input
                  type="number"
                  className="pc-input"
                  value={field.minLength ?? ""}
                  onChange={(e) => update({ minLength: e.target.value ? Number(e.target.value) : null })}
                />
              </label>
              <label className="pc-field">
                <span className="pc-label">Max Length</span>
                <input
                  type="number"
                  className="pc-input"
                  value={field.maxLength ?? ""}
                  onChange={(e) => update({ maxLength: e.target.value ? Number(e.target.value) : null })}
                />
              </label>
            </>
          )}
        </div>
      )}

      {(field.type === "text" || field.type === "textarea") && (
        <div style={{ display: "flex", gap: 16 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={Boolean(field.showCharCounter)}
              onChange={(e) => update({ showCharCounter: e.target.checked })}
            />
            Show character counter
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={Boolean(field.restrictSpecialChars)}
              onChange={(e) => update({ restrictSpecialChars: e.target.checked })}
            />
            Restrict special characters
          </label>
        </div>
      )}

      {/* Numeric settings */}
      {isNumericLike && (
        <div className="pc-grid-4">
          <label className="pc-field">
            <span className="pc-label">Min Value</span>
            <input
              type="number"
              className="pc-input"
              value={field.minValue ?? ""}
              onChange={(e) => update({ minValue: e.target.value === "" ? null : Number(e.target.value) })}
            />
          </label>
          <label className="pc-field">
            <span className="pc-label">Max Value</span>
            <input
              type="number"
              className="pc-input"
              value={field.maxValue ?? ""}
              onChange={(e) => update({ maxValue: e.target.value === "" ? null : Number(e.target.value) })}
            />
          </label>
          <label className="pc-field">
            <span className="pc-label">Step</span>
            <input
              type="number"
              className="pc-input"
              value={field.step ?? 1}
              onChange={(e) => update({ step: Number(e.target.value) || 1 })}
            />
          </label>
          <label className="pc-field">
            <span className="pc-label">Default Value</span>
            <input
              type="number"
              className="pc-input"
              value={field.defaultValue ?? ""}
              onChange={(e) => update({ defaultValue: e.target.value })}
            />
          </label>
        </div>
      )}

      {/* Dimension settings */}
      {field.type === "dimension" && (
        <div className="pc-card pc-card-compact">
          <div className="pc-grid-3">
            <label className="pc-field">
              <span className="pc-label">Unit</span>
              <select
                className="pc-select"
                value={field.unit || "cm"}
                onChange={(e) => update({ unit: e.target.value })}
              >
                <option value="cm">cm</option>
                <option value="mm">mm</option>
                <option value="in">in</option>
                <option value="ft">ft</option>
                <option value="m">m</option>
              </select>
            </label>
            <div className="pc-field">
              <span className="pc-label">Min / Max Width</span>
              <div style={{ display: "flex", gap: 4 }}>
                <input
                  type="number"
                  className="pc-input"
                  aria-label="Min Width"
                  value={field.minWidth ?? 1}
                  onChange={(e) => update({ minWidth: Number(e.target.value) })}
                />
                <input
                  type="number"
                  className="pc-input"
                  aria-label="Max Width"
                  value={field.maxWidth ?? 500}
                  onChange={(e) => update({ maxWidth: Number(e.target.value) })}
                />
              </div>
            </div>
            <div className="pc-field">
              <span className="pc-label">Min / Max Height</span>
              <div style={{ display: "flex", gap: 4 }}>
                <input
                  type="number"
                  className="pc-input"
                  aria-label="Min Height"
                  value={field.minHeight ?? 1}
                  onChange={(e) => update({ minHeight: Number(e.target.value) })}
                />
                <input
                  type="number"
                  className="pc-input"
                  aria-label="Max Height"
                  value={field.maxHeight ?? 500}
                  onChange={(e) => update({ maxHeight: Number(e.target.value) })}
                />
              </div>
            </div>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={Boolean(field.showDepth)}
              onChange={(e) => update({ showDepth: e.target.checked })}
            />
            Include Depth input (for 3D volume calculation)
          </label>
        </div>
      )}

      {/* Upload settings */}
      {isUploadLike && (
        <div className="pc-card pc-card-compact">
          <div className="pc-grid-2">
            <label className="pc-field">
              <span className="pc-label">Max File Size (MB)</span>
              <input
                type="number"
                className="pc-input"
                min={1}
                max={50}
                value={field.maxFileSizeMb ?? 10}
                onChange={(e) => update({ maxFileSizeMb: Number(e.target.value) || 10 })}
              />
            </label>
            <label className="pc-field">
              <span className="pc-label">Max Files</span>
              <input
                type="number"
                className="pc-input"
                min={1}
                max={20}
                value={field.maxFiles ?? 1}
                onChange={(e) => update({ maxFiles: Number(e.target.value) || 1 })}
              />
            </label>
          </div>
          <label className="pc-field">
            <span className="pc-label">Upload Instructions</span>
            <input
              className="pc-input"
              value={field.uploadInstructions || ""}
              onChange={(e) => update({ uploadInstructions: e.target.value })}
            />
          </label>
        </div>
      )}

      {/* Date/Time settings */}
      {isDateLike && (
        <div className="pc-grid-3">
          {(field.type === "date" || field.type === "datetime") && (
            <>
              <label className="pc-field">
                <span className="pc-label">Min Date</span>
                <input
                  type="date"
                  className="pc-input"
                  value={field.minDate || ""}
                  onChange={(e) => update({ minDate: e.target.value })}
                />
              </label>
              <label className="pc-field">
                <span className="pc-label">Max Date</span>
                <input
                  type="date"
                  className="pc-input"
                  value={field.maxDate || ""}
                  onChange={(e) => update({ maxDate: e.target.value })}
                />
              </label>
            </>
          )}
          <label className="pc-field">
            <span className="pc-label">Time Zone</span>
            <input
              className="pc-input"
              value={field.timezone || "UTC"}
              onChange={(e) => update({ timezone: e.target.value })}
            />
          </label>
        </div>
      )}

      {/* Choices list for dropdowns, swatches, radios, checkboxes, buttons, product_selector */}
      {def.supportsChoices && (
        <div className="pc-card pc-card-compact">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <strong style={{ fontSize: 13 }}>Choices ({(field.options || []).length})</strong>
            <button type="button" className="pc-btn pc-btn-sm" onClick={addOptionChoice}>
              + Add Choice
            </button>
          </div>
          {(field.type === "dropdown" || field.type === "dropdown_thumbnail") && (
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, marginBottom: 8 }}>
              <input
                type="checkbox"
                checked={Boolean(field.searchable)}
                onChange={(e) => update({ searchable: e.target.checked })}
              />
              Enable searchable dropdown
            </label>
          )}
          {field.type === "checkbox" && (
            <div className="pc-grid-2" style={{ marginBottom: 8 }}>
              <label className="pc-field" style={{ marginBottom: 0 }}>
                <span className="pc-label">Min Selections</span>
                <input
                  type="number"
                  className="pc-input"
                  value={field.minSelections ?? 0}
                  onChange={(e) => update({ minSelections: Number(e.target.value) || 0 })}
                />
              </label>
              <label className="pc-field" style={{ marginBottom: 0 }}>
                <span className="pc-label">Max Selections</span>
                <input
                  type="number"
                  className="pc-input"
                  value={field.maxSelections ?? 5}
                  onChange={(e) => update({ maxSelections: Number(e.target.value) || 5 })}
                />
              </label>
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {(field.options || []).map((opt, idx) => (
              <div
                key={opt.id || idx}
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    field.type === "color_swatch" || field.type === "color_dropdown"
                      ? "34px 1fr 1fr 80px 28px"
                      : field.type === "image_swatch" || field.type === "dropdown_thumbnail" || field.type === "product_selector"
                        ? "1fr 1fr 80px 1fr 28px"
                        : "1fr 1fr 80px 28px",
                  gap: 6,
                  alignItems: "center",
                }}
              >
                {(field.type === "color_swatch" || field.type === "color_dropdown") && (
                  <input
                    type="color"
                    value={opt.color || "#2563eb"}
                    onChange={(e) => updateOption(idx, { color: e.target.value })}
                    style={{ width: 32, height: 30, padding: 0, border: "1px solid #ccc" }}
                  />
                )}
                <input
                  className="pc-input"
                  placeholder="Label"
                  value={opt.label || ""}
                  onChange={(e) => updateOption(idx, { label: e.target.value })}
                />
                <input
                  className="pc-input"
                  placeholder="Value"
                  value={opt.value || ""}
                  onChange={(e) => updateOption(idx, { value: e.target.value })}
                />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="pc-input"
                  placeholder="+$"
                  value={opt.price ?? 0}
                  onChange={(e) => updateOption(idx, { price: Number(e.target.value) || 0 })}
                />
                {(field.type === "image_swatch" ||
                  field.type === "dropdown_thumbnail" ||
                  field.type === "product_selector") && (
                  <input
                    className="pc-input"
                    placeholder={field.type === "product_selector" ? "Variant GID / Img URL" : "Image URL"}
                    value={field.type === "product_selector" ? opt.shopifyVariantId || opt.imageUrl || "" : opt.imageUrl || ""}
                    onChange={(e) =>
                      updateOption(
                        idx,
                        field.type === "product_selector"
                          ? e.target.value.startsWith("gid://")
                            ? { shopifyVariantId: e.target.value }
                            : { imageUrl: e.target.value }
                          : { imageUrl: e.target.value },
                      )
                    }
                  />
                )}
                <button
                  type="button"
                  className="pc-btn pc-btn-sm pc-btn-danger"
                  onClick={() => removeOptionChoice(idx)}
                  aria-label="Remove choice"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Field-level Pricing Rule */}
      {def.supportsPricing && !def.supportsChoices && (
        <div className="pc-card pc-card-compact">
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={Boolean(field.pricing?.enabled)}
              onChange={(e) => updatePricing({ enabled: e.target.checked })}
            />
            Add custom price rule for this field
          </label>
          {field.pricing?.enabled && (
            <div className="pc-grid-2" style={{ marginTop: 8 }}>
              <label className="pc-field" style={{ marginBottom: 0 }}>
                <span className="pc-label">Pricing Mode</span>
                <select
                  className="pc-select"
                  value={field.pricing.mode || pricingModes[0].value}
                  onChange={(e) => updatePricing({ mode: e.target.value })}
                >
                  {pricingModes.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="pc-field" style={{ marginBottom: 0 }}>
                <span className="pc-label">Amount / Rate</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="pc-input"
                  value={field.pricing.amount ?? 0}
                  onChange={(e) => updatePricing({ amount: Number(e.target.value) || 0 })}
                />
              </label>
            </div>
          )}
        </div>
      )}

      {/* Conditional Visibility */}
      {otherFields.length > 0 && (
        <div className="pc-card pc-card-compact">
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={Boolean(field.conditions?.enabled)}
              onChange={(e) =>
                update({
                  conditions: {
                    match: "all",
                    rules: field.conditions?.rules?.length
                      ? field.conditions.rules
                      : [{ fieldKey: otherFields[0].fieldKey || otherFields[0].id, operator: "is_not_empty", value: "" }],
                    ...(field.conditions || {}),
                    enabled: e.target.checked,
                  },
                })
              }
            />
            Enable conditional visibility
          </label>
          {field.conditions?.enabled && (
            <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
              <select
                className="pc-select"
                value={field.conditions.match || "all"}
                onChange={(e) =>
                  update({ conditions: { ...field.conditions, match: e.target.value } })
                }
              >
                <option value="all">Show when ALL rules match</option>
                <option value="any">Show when ANY rule matches</option>
              </select>
              {(field.conditions.rules || []).map((rule, rIdx) => (
                <div key={rIdx} style={{ display: "grid", gridTemplateColumns: "1fr 120px 1fr 28px", gap: 6 }}>
                  <select
                    className="pc-select"
                    value={rule.fieldKey || ""}
                    onChange={(e) => {
                      const nextRules = [...field.conditions.rules];
                      nextRules[rIdx] = { ...rule, fieldKey: e.target.value };
                      update({ conditions: { ...field.conditions, rules: nextRules } });
                    }}
                  >
                    {otherFields.map((of) => (
                      <option key={of.id} value={of.fieldKey || of.id}>
                        {of.label}
                      </option>
                    ))}
                  </select>
                  <select
                    className="pc-select"
                    value={rule.operator || "equals"}
                    onChange={(e) => {
                      const nextRules = [...field.conditions.rules];
                      nextRules[rIdx] = { ...rule, operator: e.target.value };
                      update({ conditions: { ...field.conditions, rules: nextRules } });
                    }}
                  >
                    <option value="equals">equals</option>
                    <option value="not_equals">not equals</option>
                    <option value="contains">contains</option>
                    <option value="is_not_empty">is not empty</option>
                    <option value="is_empty">is empty</option>
                    <option value="greater_than">&gt;</option>
                    <option value="less_than">&lt;</option>
                  </select>
                  <input
                    className="pc-input"
                    placeholder="Value"
                    value={rule.value || ""}
                    onChange={(e) => {
                      const nextRules = [...field.conditions.rules];
                      nextRules[rIdx] = { ...rule, value: e.target.value };
                      update({ conditions: { ...field.conditions, rules: nextRules } });
                    }}
                  />
                  <button
                    type="button"
                    className="pc-btn pc-btn-sm pc-btn-danger"
                    onClick={() => {
                      const nextRules = field.conditions.rules.filter((_, i) => i !== rIdx);
                      update({ conditions: { ...field.conditions, rules: nextRules } });
                    }}
                  >
                    ✕
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="pc-btn pc-btn-sm"
                style={{ alignSelf: "flex-start" }}
                onClick={() => {
                  const nextRules = [
                    ...(field.conditions.rules || []),
                    { fieldKey: otherFields[0].fieldKey || otherFields[0].id, operator: "equals", value: "" },
                  ];
                  update({ conditions: { ...field.conditions, rules: nextRules } });
                }}
              >
                + Add Condition Rule
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
