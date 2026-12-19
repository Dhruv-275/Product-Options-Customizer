import { DEFAULT_PERSONALIZATION_SETTINGS } from "../../constants/defaults.js";

export default function PersonalizeTab({ optionSet, onUpdate }) {
  const settings = {
    ...DEFAULT_PERSONALIZATION_SETTINGS,
    ...(optionSet.personalizationSettings || {}),
  };

  const update = (patch) =>
    onUpdate({ personalizationSettings: { ...settings, ...patch } });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div className="pc-card pc-card-compact">
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 700 }}>
          <input
            type="checkbox"
            checked={Boolean(settings.enabled)}
            onChange={(e) => update({ enabled: e.target.checked })}
          />
          Enable Live Product Personalization Preview
        </label>
        <p className="pc-help" style={{ marginTop: 4 }}>
          Overlays customer text, engraving, font choice, and color directly onto the product image preview.
        </p>
      </div>

      {settings.enabled && (
        <div className="pc-card pc-card-compact">
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 14 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={Boolean(settings.allowTextPersonalization)}
                onChange={(e) => update({ allowTextPersonalization: e.target.checked })}
              />
              Text personalization &amp; customer name
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={Boolean(settings.allowEngraving)}
                onChange={(e) => update({ allowEngraving: e.target.checked })}
              />
              Engraving / monogram mode
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={Boolean(settings.allowFontSelection)}
                onChange={(e) => update({ allowFontSelection: e.target.checked })}
              />
              Live font selection sync
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={Boolean(settings.allowImagePersonalization)}
                onChange={(e) => update({ allowImagePersonalization: e.target.checked })}
              />
              Image personalization uploads
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={settings.showLivePreviewOverlay !== false}
                onChange={(e) => update({ showLivePreviewOverlay: e.target.checked })}
              />
              Show live overlay badge on product photo
            </label>
          </div>

          <div className="pc-grid-3">
            <label className="pc-field">
              <span className="pc-label">Default Font</span>
              <select
                className="pc-select"
                value={settings.defaultFont}
                onChange={(e) => update({ defaultFont: e.target.value })}
              >
                <option value="Inter, Arial, sans-serif">Modern Sans</option>
                <option value="Georgia, serif">Classic Serif</option>
                <option value="'Brush Script MT', cursive">Script</option>
                <option value="'Courier New', monospace">Monospace</option>
              </select>
            </label>
            <label className="pc-field">
              <span className="pc-label">Text Alignment</span>
              <select
                className="pc-select"
                value={settings.defaultAlignment}
                onChange={(e) => update({ defaultAlignment: e.target.value })}
              >
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>
            </label>
            <label className="pc-field">
              <span className="pc-label">Character Limit</span>
              <input
                type="number"
                className="pc-input"
                min={1}
                max={500}
                value={settings.maxCharacters ?? 60}
                onChange={(e) => update({ maxCharacters: Number(e.target.value) || 60 })}
              />
            </label>
          </div>

          <label className="pc-field" style={{ marginBottom: 0 }}>
            <span className="pc-label">Customer Personalization Instructions</span>
            <textarea
              className="pc-textarea"
              rows={2}
              value={settings.instructions || ""}
              onChange={(e) => update({ instructions: e.target.value })}
            />
          </label>
        </div>
      )}
    </div>
  );
}
