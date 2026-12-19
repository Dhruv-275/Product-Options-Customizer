import { validateCustomCss } from "../../utils/sanitize.js";
import { DEFAULT_DESIGN_SETTINGS } from "../../constants/defaults.js";

export default function DesignTab({ optionSet, onUpdate }) {
  const design = {
    ...DEFAULT_DESIGN_SETTINGS,
    ...(optionSet.designSettings || {}),
    layout: { ...DEFAULT_DESIGN_SETTINGS.layout, ...(optionSet.designSettings?.layout || {}) },
    typography: { ...DEFAULT_DESIGN_SETTINGS.typography, ...(optionSet.designSettings?.typography || {}) },
    colors: { ...DEFAULT_DESIGN_SETTINGS.colors, ...(optionSet.designSettings?.colors || {}) },
    borders: { ...DEFAULT_DESIGN_SETTINGS.borders, ...(optionSet.designSettings?.borders || {}) },
    swatches: { ...DEFAULT_DESIGN_SETTINGS.swatches, ...(optionSet.designSettings?.swatches || {}) },
    buttons: { ...DEFAULT_DESIGN_SETTINGS.buttons, ...(optionSet.designSettings?.buttons || {}) },
    display: { ...DEFAULT_DESIGN_SETTINGS.display, ...(optionSet.designSettings?.display || {}) },
  };

  const updateGroup = (group, patch) => {
    onUpdate({
      designSettings: {
        ...design,
        [group]: { ...design[group], ...patch },
      },
    });
  };

  const cssValidation = validateCustomCss(design.display.customCss || "");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* Layout */}
      <div className="pc-card pc-card-compact">
        <strong style={{ fontSize: 13, display: "block", marginBottom: 10 }}>Layout</strong>
        <div className="pc-grid-3">
          <label className="pc-field">
            <span className="pc-label">Layout Mode</span>
            <select
              className="pc-select"
              value={design.layout.mode}
              onChange={(e) => updateGroup("layout", { mode: e.target.value })}
            >
              <option value="vertical">Vertical Stack</option>
              <option value="horizontal">Horizontal Wrap</option>
              <option value="grid">Grid Layout</option>
            </select>
          </label>
          <label className="pc-field">
            <span className="pc-label">Field Spacing (px)</span>
            <input
              type="number"
              className="pc-input"
              value={design.layout.fieldSpacing}
              onChange={(e) => updateGroup("layout", { fieldSpacing: Number(e.target.value) || 0 })}
            />
          </label>
          <label className="pc-field">
            <span className="pc-label">Section Spacing (px)</span>
            <input
              type="number"
              className="pc-input"
              value={design.layout.sectionSpacing}
              onChange={(e) => updateGroup("layout", { sectionSpacing: Number(e.target.value) || 0 })}
            />
          </label>
        </div>
        {design.layout.mode === "grid" && (
          <label className="pc-field" style={{ maxWidth: 160 }}>
            <span className="pc-label">Grid Columns</span>
            <select
              className="pc-select"
              value={design.layout.columns || 2}
              onChange={(e) => updateGroup("layout", { columns: Number(e.target.value) })}
            >
              <option value={2}>2 Columns</option>
              <option value={3}>3 Columns</option>
            </select>
          </label>
        )}
      </div>

      {/* Typography */}
      <div className="pc-card pc-card-compact">
        <strong style={{ fontSize: 13, display: "block", marginBottom: 10 }}>Typography</strong>
        <div className="pc-grid-3">
          <label className="pc-field">
            <span className="pc-label">Font Family</span>
            <select
              className="pc-select"
              value={design.typography.fontFamily}
              onChange={(e) => updateGroup("typography", { fontFamily: e.target.value })}
            >
              <option value="inherit">Theme Default</option>
              <option value="Inter, sans-serif">Inter</option>
              <option value="Georgia, serif">Georgia Serif</option>
              <option value="'Helvetica Neue', Arial, sans-serif">Helvetica / Arial</option>
              <option value="'Courier New', monospace">Monospace</option>
            </select>
          </label>
          <label className="pc-field">
            <span className="pc-label">Input Font Size (px)</span>
            <input
              type="number"
              className="pc-input"
              value={design.typography.fontSize}
              onChange={(e) => updateGroup("typography", { fontSize: Number(e.target.value) || 14 })}
            />
          </label>
          <label className="pc-field">
            <span className="pc-label">Label Size (px)</span>
            <input
              type="number"
              className="pc-input"
              value={design.typography.labelSize}
              onChange={(e) => updateGroup("typography", { labelSize: Number(e.target.value) || 14 })}
            />
          </label>
        </div>
      </div>

      {/* Colors */}
      <div className="pc-card pc-card-compact">
        <strong style={{ fontSize: 13, display: "block", marginBottom: 10 }}>Colors</strong>
        <div className="pc-grid-4">
          {[
            ["primary", "Primary"],
            ["selected", "Selected"],
            ["background", "Background"],
            ["border", "Border"],
            ["text", "Text"],
            ["secondary", "Secondary"],
            ["error", "Error"],
          ].map(([key, label]) => (
            <label key={key} className="pc-field" style={{ marginBottom: 4 }}>
              <span className="pc-label">{label}</span>
              <input
                type="color"
                className="pc-input"
                style={{ height: 34, padding: 2 }}
                value={design.colors[key] || "#111827"}
                onChange={(e) => updateGroup("colors", { [key]: e.target.value })}
              />
            </label>
          ))}
        </div>
      </div>

      {/* Borders, Swatches, Buttons */}
      <div className="pc-card pc-card-compact">
        <strong style={{ fontSize: 13, display: "block", marginBottom: 10 }}>
          Borders, Swatches &amp; Buttons
        </strong>
        <div className="pc-grid-3">
          <label className="pc-field">
            <span className="pc-label">Border Radius (px)</span>
            <input
              type="number"
              className="pc-input"
              value={design.borders.radius}
              onChange={(e) => updateGroup("borders", { radius: Number(e.target.value) || 0 })}
            />
          </label>
          <label className="pc-field">
            <span className="pc-label">Input Height (px)</span>
            <input
              type="number"
              className="pc-input"
              value={design.borders.inputHeight}
              onChange={(e) => updateGroup("borders", { inputHeight: Number(e.target.value) || 36 })}
            />
          </label>
          <label className="pc-field">
            <span className="pc-label">Swatch Shape</span>
            <select
              className="pc-select"
              value={design.swatches.shape}
              onChange={(e) => updateGroup("swatches", { shape: e.target.value })}
            >
              <option value="circle">Circle</option>
              <option value="rounded">Rounded Square</option>
              <option value="square">Square</option>
            </select>
          </label>
          <label className="pc-field">
            <span className="pc-label">Swatch Size (px)</span>
            <input
              type="number"
              className="pc-input"
              value={design.swatches.size}
              onChange={(e) => updateGroup("swatches", { size: Number(e.target.value) || 34 })}
            />
          </label>
          <label className="pc-field">
            <span className="pc-label">Button Background</span>
            <input
              type="color"
              className="pc-input"
              style={{ height: 34, padding: 2 }}
              value={design.buttons.backgroundColor}
              onChange={(e) => updateGroup("buttons", { backgroundColor: e.target.value })}
            />
          </label>
          <label className="pc-field">
            <span className="pc-label">Button Text Color</span>
            <input
              type="color"
              className="pc-input"
              style={{ height: 34, padding: 2 }}
              value={design.buttons.textColor}
              onChange={(e) => updateGroup("buttons", { textColor: e.target.value })}
            />
          </label>
        </div>
      </div>

      {/* Display & Custom CSS */}
      <div className="pc-card pc-card-compact">
        <strong style={{ fontSize: 13, display: "block", marginBottom: 8 }}>Display &amp; Custom CSS</strong>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 14, marginBottom: 10 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={design.display.showTooltips !== false}
              onChange={(e) => updateGroup("display", { showTooltips: e.target.checked })}
            />
            Show swatch tooltips
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={design.display.showDescriptions !== false}
              onChange={(e) => updateGroup("display", { showDescriptions: e.target.checked })}
            />
            Show field descriptions
          </label>
        </div>
        <label className="pc-field" style={{ marginBottom: 0 }}>
          <span className="pc-label">Custom Scoped CSS (optional)</span>
          <textarea
            className="pc-textarea"
            rows={4}
            placeholder=".pc-option-label { letter-spacing: 0.02em; }"
            value={design.display.customCss || ""}
            onChange={(e) => updateGroup("display", { customCss: e.target.value })}
          />
          {!cssValidation.valid && (
            <div style={{ fontSize: 12, color: "var(--pc-critical)", marginTop: 4 }}>
              {cssValidation.errors.join(" ")}
            </div>
          )}
        </label>
      </div>
    </div>
  );
}
