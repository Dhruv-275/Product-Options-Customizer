import { getFieldTypeDefinition } from "../constants/fieldTypes.js";
import { evaluateConditions, validateConditionalGraph } from "./conditions.js";
import { evaluateFormula } from "./pricing.js";
import { validateCustomCss } from "./sanitize.js";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[+\d][\d\s\-().]{5,22}$/;
const HEX_COLOR_REGEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const SPECIAL_CHAR_REGEX = /[^a-zA-Z0-9\s.,'\-_]/;

const EXECUTABLE_EXTENSIONS = new Set([
  "exe", "bat", "cmd", "sh", "bash", "ps1", "vbs", "js", "mjs", "cjs",
  "msi", "dll", "so", "dylib", "app", "jar", "php", "py", "rb", "pl",
  "cgi", "html", "htm", "svgz",
]);

const ALLOWED_FILE_EXTENSIONS = {
  "image/png": ["png"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/webp": ["webp"],
  "image/gif": ["gif"],
  "application/pdf": ["pdf"],
  "text/plain": ["txt"],
  "text/csv": ["csv"],
};

function isEmpty(value) {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object") {
    if ("width" in value || "height" in value) {
      return !value.width && !value.height;
    }
    return Object.keys(value).length === 0;
  }
  return false;
}

/**
 * Validates a customer-supplied value for a single field.
 */
export function validateFieldValue(field, value, allValues = {}, requiredErrorFallback = "This field is required.") {
  const def = getFieldTypeDefinition(field.type);
  if (!def || def.isStatic || field.type === "hidden") return null;

  if (!evaluateConditions(field.conditions, allValues)) {
    return null;
  }

  const required = Boolean(field.required);
  const empty = isEmpty(value);

  if (required && empty) {
    return field.errorMessage || requiredErrorFallback;
  }
  if (empty) return null;

  if (field.type === "text" || field.type === "textarea") {
    const str = String(value);
    if (field.minLength && str.length < Number(field.minLength)) {
      return field.errorMessage || `Minimum ${field.minLength} characters required.`;
    }
    if (field.maxLength && str.length > Number(field.maxLength)) {
      return field.errorMessage || `Maximum ${field.maxLength} characters allowed.`;
    }
    if (field.restrictSpecialChars && SPECIAL_CHAR_REGEX.test(str)) {
      return field.errorMessage || "Special characters are not allowed.";
    }
    if (field.customPattern) {
      try {
        const re = new RegExp(field.customPattern);
        if (!re.test(str)) {
          return field.errorMessage || "Value does not match the required format.";
        }
      } catch {
        // Ignore invalid merchant regex at runtime
      }
    }
  }

  if (field.type === "email" && !EMAIL_REGEX.test(String(value).trim())) {
    return field.errorMessage || "Please enter a valid email address.";
  }

  if (field.type === "phone" && !PHONE_REGEX.test(String(value).trim())) {
    return field.errorMessage || "Please enter a valid phone number.";
  }

  if (field.type === "url") {
    try {
      const parsed = new URL(String(value).trim());
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return field.errorMessage || "URL must start with http:// or https://.";
      }
    } catch {
      return field.errorMessage || "Please enter a valid URL.";
    }
  }

  if (field.type === "color_picker" && !HEX_COLOR_REGEX.test(String(value).trim())) {
    return field.errorMessage || "Please enter a valid hex color (e.g. #2563eb).";
  }

  if (field.type === "number" || field.type === "range" || field.type === "quantity_selector") {
    const num = Number(value);
    if (!Number.isFinite(num)) {
      return field.errorMessage || "Please enter a valid number.";
    }
    if (field.minValue !== null && field.minValue !== undefined && field.minValue !== "" && num < Number(field.minValue)) {
      return field.errorMessage || `Value must be at least ${field.minValue}.`;
    }
    if (field.maxValue !== null && field.maxValue !== undefined && field.maxValue !== "" && num > Number(field.maxValue)) {
      return field.errorMessage || `Value must be at most ${field.maxValue}.`;
    }
  }

  if (field.type === "dimension") {
    const w = Number(value?.width);
    const h = Number(value?.height);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
      return field.errorMessage || "Width and height must be positive numbers.";
    }
    if (field.minWidth && w < Number(field.minWidth)) {
      return field.errorMessage || `Width must be at least ${field.minWidth}.`;
    }
    if (field.maxWidth && w > Number(field.maxWidth)) {
      return field.errorMessage || `Width must be at most ${field.maxWidth}.`;
    }
    if (field.minHeight && h < Number(field.minHeight)) {
      return field.errorMessage || `Height must be at least ${field.minHeight}.`;
    }
    if (field.maxHeight && h > Number(field.maxHeight)) {
      return field.errorMessage || `Height must be at most ${field.maxHeight}.`;
    }
    if (field.showDepth) {
      const d = Number(value?.depth);
      if (!Number.isFinite(d) || d <= 0) {
        return field.errorMessage || "Depth must be a positive number.";
      }
      if (field.minDepth && d < Number(field.minDepth)) {
        return field.errorMessage || `Depth must be at least ${field.minDepth}.`;
      }
      if (field.maxDepth && d > Number(field.maxDepth)) {
        return field.errorMessage || `Depth must be at most ${field.maxDepth}.`;
      }
    }
  }

  if (field.type === "checkbox") {
    const arr = Array.isArray(value) ? value : [value];
    if (field.minSelections && arr.length < Number(field.minSelections)) {
      return field.errorMessage || `Select at least ${field.minSelections} option(s).`;
    }
    if (field.maxSelections && arr.length > Number(field.maxSelections)) {
      return field.errorMessage || `Select at most ${field.maxSelections} option(s).`;
    }
  }

  if (field.type === "date" || field.type === "datetime") {
    const rawDate = String(value).slice(0, 10);
    if (field.minDate && rawDate < field.minDate) {
      return field.errorMessage || `Date must be on or after ${field.minDate}.`;
    }
    if (field.maxDate && rawDate > field.maxDate) {
      return field.errorMessage || `Date must be on or before ${field.maxDate}.`;
    }
    if (Array.isArray(field.disabledDates) && field.disabledDates.includes(rawDate)) {
      return field.errorMessage || "The selected date is unavailable.";
    }
    if (field.disableWeekends) {
      const day = new Date(`${rawDate}T00:00:00Z`).getUTCDay();
      if (day === 0 || day === 6) {
        return field.errorMessage || "Weekends are unavailable for selection.";
      }
    }
  }

  return null;
}

/**
 * Validates all visible fields and required groups in an option set.
 */
export function validateOptionSetSubmission(optionSet, values = {}, requiredFallback = "This field is required.") {
  const errors = {};
  const fields = Array.isArray(optionSet?.fields) ? optionSet.fields : [];
  const groups = Array.isArray(optionSet?.groups) ? optionSet.groups : [];
  const groupMap = new Map(groups.map((g) => [g.id, g]));

  for (const field of fields) {
    const group = field.groupId ? groupMap.get(field.groupId) : null;
    if (group && !evaluateConditions(group.conditions, values)) continue;
    const key = field.fieldKey || field.id;
    const err = validateFieldValue(field, values[key], values, requiredFallback);
    if (err) errors[key] = err;
  }

  for (const group of groups) {
    if (!group.requiredGroup) continue;
    if (!evaluateConditions(group.conditions, values)) continue;
    const groupFields = fields.filter((f) => f.groupId === group.id && !getFieldTypeDefinition(f.type)?.isStatic);
    const hasAnyValue = groupFields.some((f) => !isEmpty(values[f.fieldKey || f.id]));
    if (!hasAnyValue && groupFields.length > 0) {
      const firstKey = groupFields[0].fieldKey || groupFields[0].id;
      if (!errors[firstKey]) {
        errors[firstKey] = `Please complete at least one option in "${group.name}".`;
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Validates an entire option set before publishing.
 */
export function validateOptionSetForPublish(optionSet) {
  const errors = [];

  if (!optionSet?.name || !String(optionSet.name).trim()) {
    errors.push("Option set name is required.");
  }

  const fields = Array.isArray(optionSet?.fields) ? optionSet.fields : [];
  const groups = Array.isArray(optionSet?.groups) ? optionSet.groups : [];

  const interactiveFields = fields.filter((f) => {
    const def = getFieldTypeDefinition(f.type);
    return def && !def.isStatic;
  });

  if (fields.length === 0 || interactiveFields.length === 0) {
    errors.push("Add at least one customization input field before publishing.");
  }

  const seenIds = new Set();
  const seenKeys = new Set();

  for (const field of fields) {
    const def = getFieldTypeDefinition(field.type);
    if (!def) {
      errors.push(`Unknown field type "${field.type}".`);
      continue;
    }
    if (!field.id) {
      errors.push("Every field must have a unique ID.");
    } else if (seenIds.has(field.id)) {
      errors.push(`Duplicate field ID detected: "${field.id}".`);
    } else {
      seenIds.add(field.id);
    }

    const fKey = field.fieldKey || field.id;
    if (!fKey) {
      errors.push(`Field "${field.label || field.id}" is missing a unique field identifier.`);
    } else if (seenKeys.has(fKey)) {
      errors.push(`Duplicate field identifier detected: "${fKey}".`);
    } else {
      seenKeys.add(fKey);
    }

    if (field.type !== "divider" && (!field.label || !String(field.label).trim())) {
      errors.push(`Field "${fKey}" must have a label.`);
    }

    if (def.supportsChoices) {
      const opts = Array.isArray(field.options) ? field.options : [];
      if (opts.length === 0) {
        errors.push(`Field "${field.label || fKey}" requires at least one option.`);
      }
      for (const opt of opts) {
        if (!opt.label || !String(opt.label).trim()) {
          errors.push(`Field "${field.label || fKey}" has an option with an empty label.`);
        }
        if (opt.price !== undefined && opt.price !== null && (!Number.isFinite(Number(opt.price)) || Number(opt.price) < 0)) {
          errors.push(`Field "${field.label || fKey}" has an invalid negative/non-numeric option price.`);
        }
      }
    }

    if (field.pricing?.enabled) {
      const amt = Number(field.pricing.amount);
      if (!Number.isFinite(amt) || amt < 0) {
        errors.push(`Field "${field.label || fKey}" has an invalid pricing amount.`);
      }
    }

    if (field.type === "dimension") {
      if (Number(field.minWidth) > Number(field.maxWidth)) {
        errors.push(`Field "${field.label || fKey}" has minWidth greater than maxWidth.`);
      }
      if (Number(field.minHeight) > Number(field.maxHeight)) {
        errors.push(`Field "${field.label || fKey}" has minHeight greater than maxHeight.`);
      }
    }
  }

  // Group validation
  const seenGroupNames = new Set();
  for (const grp of groups) {
    const gName = String(grp.name || "").trim().toLowerCase();
    if (!gName) {
      errors.push("Option groups must have a name.");
    } else if (seenGroupNames.has(gName)) {
      errors.push(`Duplicate option group name: "${grp.name}".`);
    } else {
      seenGroupNames.add(gName);
    }
  }

  // Conditional graph validation
  errors.push(...validateConditionalGraph(fields, groups));

  // Formula validation
  const calc = optionSet?.calculationSettings || {};
  if (calc.formulaEnabled && calc.formula) {
    const res = evaluateFormula(calc.formula, {
      basePrice: 100,
      qty: 1,
      chars: 10,
      selections: 1,
      width: 10,
      height: 20,
      depth: 1,
      area: 200,
      volume: 200,
      currentAddOn: 0,
    });
    if (!res.valid) {
      errors.push(`Calculation formula is invalid: ${res.error}`);
    }
  }

  // Custom CSS validation
  const cssCheck = validateCustomCss(optionSet?.designSettings?.display?.customCss || "");
  if (!cssCheck.valid) {
    errors.push(...cssCheck.errors);
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Checks binary file magic bytes against expected MIME type to prevent spoofed executables.
 */
export function verifyFileMagicBytes(buffer, mimeType) {
  if (!buffer || buffer.length < 4) return false;
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);

  if (mimeType === "image/png") {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (mimeType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/gif") {
    return bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38;
  }
  if (mimeType === "image/webp") {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
    );
  }
  if (mimeType === "application/pdf") {
    return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46; // %PDF
  }
  if (mimeType === "text/plain" || mimeType === "text/csv") {
    // Reject null bytes (binary executables)
    for (let i = 0; i < Math.min(bytes.length, 512); i++) {
      if (bytes[i] === 0x00) return false;
    }
    return true;
  }
  return false;
}

export function validateUploadMetadata({
  fileName,
  mimeType,
  fileSize,
  allowedTypes = ["image/png", "image/jpeg", "image/webp", "application/pdf"],
  maxFileSizeMb = 10,
}) {
  const errors = [];
  const ext = String(fileName || "").split(".").pop()?.toLowerCase() || "";

  if (!ext || EXECUTABLE_EXTENSIONS.has(ext)) {
    errors.push(`File extension ".${ext || "unknown"}" is blocked for security reasons.`);
  }

  if (!allowedTypes.includes(mimeType)) {
    errors.push(`File type "${mimeType || "unknown"}" is not permitted for this field.`);
  } else {
    const expectedExts = ALLOWED_FILE_EXTENSIONS[mimeType] || [];
    if (expectedExts.length > 0 && !expectedExts.includes(ext)) {
      errors.push(`File extension ".${ext}" does not match MIME type "${mimeType}".`);
    }
  }

  const maxBytes = Math.max(1, Number(maxFileSizeMb) || 10) * 1024 * 1024;
  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    errors.push("Uploaded file is empty.");
  } else if (fileSize > maxBytes) {
    errors.push(`File exceeds maximum allowed size of ${maxFileSizeMb} MB.`);
  }

  return {
    valid: errors.length === 0,
    extension: ext,
    errors,
  };
}
