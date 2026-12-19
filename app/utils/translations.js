import { DEFAULT_TRANSLATIONS } from "../constants/defaults.js";

/**
 * Resolves a localized string with graceful fallback:
 * requested locale -> base language -> default language -> fallback text.
 */
export function resolveLocaleChain(translations, requestedLocale) {
  const defLang = translations?.defaultLanguage || "en";
  const chain = [];
  if (requestedLocale) {
    chain.push(requestedLocale);
    const base = String(requestedLocale).split("-")[0];
    if (base && base !== requestedLocale) chain.push(base);
  }
  if (!chain.includes(defLang)) chain.push(defLang);
  if (!chain.includes("en")) chain.push("en");
  return chain;
}

export function getTranslatedLabel(translations, key, requestedLocale, fallback = "") {
  const chain = resolveLocaleChain(translations, requestedLocale);
  for (const loc of chain) {
    const val = translations?.labels?.[loc]?.[key];
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      return String(val);
    }
  }
  return DEFAULT_TRANSLATIONS.labels.en[key] || fallback;
}

export function getTranslatedField(field, translations, requestedLocale) {
  const fieldKey = field.fieldKey || field.id;
  const chain = resolveLocaleChain(translations, requestedLocale);

  let merged = {};
  for (let i = chain.length - 1; i >= 0; i--) {
    const locEntry = translations?.fields?.[chain[i]]?.[fieldKey];
    if (locEntry && typeof locEntry === "object") {
      merged = {
        ...merged,
        ...Object.fromEntries(
          Object.entries(locEntry).filter(
            ([k, v]) => k !== "options" && v !== undefined && v !== null && String(v).trim() !== "",
          ),
        ),
        options: {
          ...(merged.options || {}),
          ...(locEntry.options || {}),
        },
      };
    }
  }

  return {
    ...field,
    label: merged.label || field.label,
    placeholder: merged.placeholder || field.placeholder,
    description: merged.description || field.description,
    helpText: merged.helpText || field.helpText,
    errorMessage: merged.errorMessage || field.errorMessage,
    options: Array.isArray(field.options)
      ? field.options.map((opt) => ({
          ...opt,
          label: merged.options?.[opt.value] || opt.label,
        }))
      : field.options,
  };
}
