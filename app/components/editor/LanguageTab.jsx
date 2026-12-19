import { useState } from "react";
import { DEFAULT_TRANSLATIONS } from "../../constants/defaults.js";

const COMMON_LOCALES = [
  { code: "en", name: "English" },
  { code: "es", name: "Spanish" },
  { code: "fr", name: "French" },
  { code: "de", name: "German" },
  { code: "it", name: "Italian" },
  { code: "pt", name: "Portuguese" },
  { code: "nl", name: "Dutch" },
  { code: "ja", name: "Japanese" },
];

export default function LanguageTab({ optionSet, onUpdate, previewLocale, onPreviewLocaleChange }) {
  const translations = {
    ...DEFAULT_TRANSLATIONS,
    ...(optionSet.translations || {}),
    labels: { ...DEFAULT_TRANSLATIONS.labels, ...(optionSet.translations?.labels || {}) },
    fields: { ...(optionSet.translations?.fields || {}) },
  };

  const supported = Array.isArray(translations.supportedLanguages)
    ? translations.supportedLanguages
    : ["en"];
  const [editingLocale, setEditingLocale] = useState(
    previewLocale || translations.defaultLanguage || "en",
  );
  const [newLocale, setNewLocale] = useState("es");

  const updateTranslations = (next) => {
    onUpdate({ translations: next });
  };

  const addLocale = () => {
    if (!newLocale || supported.includes(newLocale)) return;
    updateTranslations({
      ...translations,
      supportedLanguages: [...supported, newLocale],
    });
    setEditingLocale(newLocale);
    onPreviewLocaleChange?.(newLocale);
  };

  const updateFieldTranslation = (fieldKey, prop, value) => {
    const locFields = translations.fields[editingLocale] || {};
    const current = locFields[fieldKey] || {};
    updateTranslations({
      ...translations,
      fields: {
        ...translations.fields,
        [editingLocale]: {
          ...locFields,
          [fieldKey]: {
            ...current,
            [prop]: value,
          },
        },
      },
    });
  };

  const updateOptionTranslation = (fieldKey, optValue, labelText) => {
    const locFields = translations.fields[editingLocale] || {};
    const current = locFields[fieldKey] || {};
    updateTranslations({
      ...translations,
      fields: {
        ...translations.fields,
        [editingLocale]: {
          ...locFields,
          [fieldKey]: {
            ...current,
            options: {
              ...(current.options || {}),
              [optValue]: labelText,
            },
          },
        },
      },
    });
  };

  const updateGlobalLabel = (key, value) => {
    updateTranslations({
      ...translations,
      labels: {
        ...translations.labels,
        [editingLocale]: {
          ...(translations.labels[editingLocale] || {}),
          [key]: value,
        },
      },
    });
  };

  const fields = optionSet.fields || [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div className="pc-card pc-card-compact">
        <div className="pc-grid-2">
          <label className="pc-field">
            <span className="pc-label">Default Language</span>
            <select
              className="pc-select"
              value={translations.defaultLanguage || "en"}
              onChange={(e) =>
                updateTranslations({ ...translations, defaultLanguage: e.target.value })
              }
            >
              {supported.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </label>
          <div className="pc-field">
            <label className="pc-label" htmlFor="lang-add-sel">Add Translation Language</label>
            <div style={{ display: "flex", gap: 6 }}>
              <select
                id="lang-add-sel"
                className="pc-select"
                value={newLocale}
                onChange={(e) => setNewLocale(e.target.value)}
              >
                {COMMON_LOCALES.map((loc) => (
                  <option key={loc.code} value={loc.code}>
                    {loc.name} ({loc.code})
                  </option>
                ))}
              </select>
              <button type="button" className="pc-btn" onClick={addLocale}>
                Add
              </button>
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
          {supported.map((code) => (
            <button
              key={code}
              type="button"
              className={`pc-btn pc-btn-sm ${editingLocale === code ? "pc-btn-primary" : ""}`}
              onClick={() => {
                setEditingLocale(code);
                onPreviewLocaleChange?.(code);
              }}
            >
              Edit: {code.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Global UI Messages */}
      <div className="pc-card pc-card-compact">
        <strong style={{ fontSize: 13, display: "block", marginBottom: 8 }}>
          System Strings ({editingLocale.toUpperCase()})
        </strong>
        <div className="pc-grid-2">
          <label className="pc-field">
            <span className="pc-label">Required Field Error</span>
            <input
              className="pc-input"
              placeholder={DEFAULT_TRANSLATIONS.labels.en.requiredFieldError}
              value={translations.labels[editingLocale]?.requiredFieldError || ""}
              onChange={(e) => updateGlobalLabel("requiredFieldError", e.target.value)}
            />
          </label>
          <label className="pc-field">
            <span className="pc-label">Estimated Total Label</span>
            <input
              className="pc-input"
              placeholder={DEFAULT_TRANSLATIONS.labels.en.addOnEstimateLabel}
              value={translations.labels[editingLocale]?.addOnEstimateLabel || ""}
              onChange={(e) => updateGlobalLabel("addOnEstimateLabel", e.target.value)}
            />
          </label>
        </div>
      </div>

      {/* Per-Field Translations */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {fields.map((field) => {
          const fKey = field.fieldKey || field.id;
          const locEntry = translations.fields[editingLocale]?.[fKey] || {};
          return (
            <div key={field.id} className="pc-card pc-card-compact">
              <strong style={{ fontSize: 13, display: "block", marginBottom: 8 }}>
                {field.label} ({fKey})
              </strong>
              <div className="pc-grid-2">
                <label className="pc-field">
                  <span className="pc-label">Translated Label</span>
                  <input
                    className="pc-input"
                    placeholder={field.label}
                    value={locEntry.label || ""}
                    onChange={(e) => updateFieldTranslation(fKey, "label", e.target.value)}
                  />
                </label>
                <label className="pc-field">
                  <span className="pc-label">Translated Placeholder</span>
                  <input
                    className="pc-input"
                    placeholder={field.placeholder || ""}
                    value={locEntry.placeholder || ""}
                    onChange={(e) => updateFieldTranslation(fKey, "placeholder", e.target.value)}
                  />
                </label>
                <label className="pc-field">
                  <span className="pc-label">Translated Description</span>
                  <input
                    className="pc-input"
                    placeholder={field.description || ""}
                    value={locEntry.description || ""}
                    onChange={(e) => updateFieldTranslation(fKey, "description", e.target.value)}
                  />
                </label>
                <label className="pc-field">
                  <span className="pc-label">Translated Error Message</span>
                  <input
                    className="pc-input"
                    placeholder={field.errorMessage || ""}
                    value={locEntry.errorMessage || ""}
                    onChange={(e) => updateFieldTranslation(fKey, "errorMessage", e.target.value)}
                  />
                </label>
              </div>
              {Array.isArray(field.options) && field.options.length > 0 && (
                <div style={{ marginTop: 6 }}>
                  <div className="pc-help" style={{ marginBottom: 4 }}>Option Value Labels:</div>
                  <div className="pc-grid-2">
                    {field.options.map((opt) => (
                      <input
                        key={opt.id || opt.value}
                        className="pc-input"
                        placeholder={opt.label}
                        value={locEntry.options?.[opt.value] || ""}
                        onChange={(e) =>
                          updateOptionTranslation(fKey, opt.value, e.target.value)
                        }
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
