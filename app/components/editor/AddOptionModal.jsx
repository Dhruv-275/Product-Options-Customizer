import { useMemo, useState } from "react";
import { FIELD_CATEGORIES, FIELD_TYPES, createFieldInstance } from "../../constants/fieldTypes.js";
import OptionSetPreviewRenderer from "../OptionSetPreviewRenderer.jsx";

export default function AddOptionModal({ open, groups = [], onAdd, onClose }) {
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [selectedType, setSelectedType] = useState("text");
  const [targetGroupId, setTargetGroupId] = useState("");

  const filteredFields = useMemo(() => {
    const q = search.trim().toLowerCase();
    return FIELD_TYPES.filter((f) => {
      if (activeCategory !== "all" && f.category !== activeCategory) return false;
      if (!q) return true;
      return (
        f.label.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q) ||
        f.type.toLowerCase().includes(q)
      );
    });
  }, [search, activeCategory]);

  const selectedDef = useMemo(
    () => FIELD_TYPES.find((f) => f.type === selectedType) || FIELD_TYPES[0],
    [selectedType],
  );

  const previewField = useMemo(() => {
    if (!selectedDef) return null;
    return createFieldInstance(selectedDef.type, { id: `preview_${selectedDef.type}` });
  }, [selectedDef]);

  if (!open) return null;

  return (
    <div className="pc-modal-backdrop" role="dialog" aria-modal="true" aria-label="Add Option Field">
      <div className="pc-modal" style={{ width: "min(1040px, 100%)", height: "84vh" }}>
        {/* Header */}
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
          <div>
            <h3 style={{ margin: 0, fontSize: 16 }}>Add Customization Field</h3>
            <div className="pc-help">Choose from {FIELD_TYPES.length} field types across 6 categories</div>
          </div>
          <input
            type="search"
            className="pc-input"
            style={{ maxWidth: 320 }}
            placeholder="Search field types..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="button" className="pc-btn pc-btn-sm" onClick={onClose}>
            ✕
          </button>
        </div>

        {/* Body */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "180px 1fr 290px",
            flex: 1,
            minHeight: 0,
          }}
        >
          {/* Categories */}
          <div style={{ borderRight: "1px solid var(--pc-border)", padding: 10, overflowY: "auto" }}>
            <button
              type="button"
              className={`pc-sidebar-tab ${activeCategory === "all" ? "is-active" : ""}`}
              onClick={() => setActiveCategory("all")}
            >
              All Field Types ({FIELD_TYPES.length})
            </button>
            {FIELD_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`pc-sidebar-tab ${activeCategory === cat.id ? "is-active" : ""}`}
                onClick={() => setActiveCategory(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {/* Field Cards */}
          <div style={{ padding: 14, overflowY: "auto" }}>
            <div className="pc-grid-2" style={{ gap: 10 }}>
              {filteredFields.map((field) => {
                const isSelected = field.type === selectedType;
                return (
                  <button
                    key={field.type}
                    type="button"
                    onClick={() => setSelectedType(field.type)}
                    style={{
                      textAlign: "left",
                      padding: 12,
                      borderRadius: 8,
                      border: isSelected
                        ? "2px solid var(--pc-accent)"
                        : "1px solid var(--pc-border)",
                      background: isSelected ? "#eef2ff" : "#ffffff",
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                      <strong style={{ fontSize: 13 }}>{field.label}</strong>
                      <span className="pc-badge pc-badge-disabled">{field.type}</span>
                    </div>
                    <div style={{ fontSize: 12, color: "var(--pc-text-subdued)", lineHeight: 1.4 }}>
                      {field.description}
                    </div>
                  </button>
                );
              })}
              {filteredFields.length === 0 && (
                <div style={{ padding: 24, color: "var(--pc-text-subdued)" }}>
                  No field types match &ldquo;{search}&rdquo;.
                </div>
              )}
            </div>
          </div>

          {/* Selected Field Preview */}
          <div
            style={{
              borderLeft: "1px solid var(--pc-border)",
              background: "#f9fafb",
              padding: 14,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              overflowY: "auto",
            }}
          >
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--pc-text-subdued)", marginBottom: 6 }}>
                Selected Field Preview
              </div>
              <h4 style={{ margin: "0 0 4px", fontSize: 15 }}>{selectedDef?.label}</h4>
              <p className="pc-help" style={{ marginBottom: 12 }}>{selectedDef?.description}</p>

              {previewField && (
                <div className="pc-card pc-card-compact">
                  <OptionSetPreviewRenderer
                    optionSet={{
                      fields: [previewField],
                      groups: [],
                      calculationSettings: { enabled: false },
                    }}
                    interactive={false}
                  />
                </div>
              )}

              {groups.length > 0 && (
                <div className="pc-field" style={{ marginTop: 14 }}>
                  <label className="pc-label" htmlFor="add-opt-group">Add inside Option Group</label>
                  <select
                    id="add-opt-group"
                    className="pc-select"
                    value={targetGroupId}
                    onChange={(e) => setTargetGroupId(e.target.value)}
                  >
                    <option value="">No Group (Top-level)</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: "12px 18px",
            borderTop: "1px solid var(--pc-border)",
            display: "flex",
            justifyContent: "flex-end",
            gap: 8,
            background: "#ffffff",
          }}
        >
          <button type="button" className="pc-btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="pc-btn pc-btn-primary"
            onClick={() => {
              onAdd(selectedType, targetGroupId || null);
              onClose();
            }}
          >
            Add {selectedDef?.label || "Field"}
          </button>
        </div>
      </div>
    </div>
  );
}
