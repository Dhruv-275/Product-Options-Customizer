function isEmptyValue(val) {
  if (val === null || val === undefined) return true;
  if (typeof val === "string") return val.trim() === "";
  if (Array.isArray(val)) return val.length === 0;
  if (typeof val === "object") {
    if ("width" in val || "height" in val) {
      return !val.width && !val.height;
    }
    return Object.keys(val).length === 0;
  }
  return false;
}

function normalizeComparable(val) {
  if (typeof val === "boolean") return val ? "true" : "false";
  if (Array.isArray(val)) return val.map((v) => String(v));
  if (val === null || val === undefined) return "";
  return String(val);
}

/**
 * Evaluates a single conditional rule against current customer selections.
 */
export function evaluateRule(rule, values = {}) {
  if (!rule || !rule.fieldKey) return true;
  const raw = values[rule.fieldKey];
  const op = rule.operator || "equals";
  const target = rule.value ?? "";

  switch (op) {
    case "is_empty":
      return isEmptyValue(raw);
    case "is_not_empty":
      return !isEmptyValue(raw);
    case "equals": {
      if (Array.isArray(raw)) return raw.map(String).includes(String(target));
      return normalizeComparable(raw).toLowerCase() === String(target).toLowerCase();
    }
    case "not_equals": {
      if (Array.isArray(raw)) return !raw.map(String).includes(String(target));
      return normalizeComparable(raw).toLowerCase() !== String(target).toLowerCase();
    }
    case "contains": {
      if (Array.isArray(raw)) {
        return raw.some((item) =>
          String(item).toLowerCase().includes(String(target).toLowerCase()),
        );
      }
      return normalizeComparable(raw).toLowerCase().includes(String(target).toLowerCase());
    }
    case "not_contains": {
      if (Array.isArray(raw)) {
        return !raw.some((item) =>
          String(item).toLowerCase().includes(String(target).toLowerCase()),
        );
      }
      return !normalizeComparable(raw).toLowerCase().includes(String(target).toLowerCase());
    }
    case "greater_than": {
      const a = Number(raw);
      const b = Number(target);
      return Number.isFinite(a) && Number.isFinite(b) && a > b;
    }
    case "less_than": {
      const a = Number(raw);
      const b = Number(target);
      return Number.isFinite(a) && Number.isFinite(b) && a < b;
    }
    case "in": {
      const list = Array.isArray(target)
        ? target.map((t) => String(t).trim().toLowerCase())
        : String(target)
            .split(",")
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean);
      if (Array.isArray(raw)) {
        return raw.some((item) => list.includes(String(item).trim().toLowerCase()));
      }
      return list.includes(normalizeComparable(raw).trim().toLowerCase());
    }
    default:
      return true;
  }
}

/**
 * Evaluates a field or group's `conditions` block.
 */
export function evaluateConditions(conditions, values = {}) {
  if (!conditions || !conditions.enabled) return true;
  const rules = Array.isArray(conditions.rules) ? conditions.rules : [];
  if (rules.length === 0) return true;
  if (conditions.match === "any") {
    return rules.some((rule) => evaluateRule(rule, values));
  }
  return rules.every((rule) => evaluateRule(rule, values));
}

/**
 * Checks field condition references for unknown targets, self-references, or cycles.
 */
export function validateConditionalGraph(fields = [], groups = []) {
  const errors = [];
  const fieldKeys = new Set(fields.map((f) => f.fieldKey || f.id).filter(Boolean));
  const adjacency = new Map();

  for (const field of fields) {
    const key = field.fieldKey || field.id;
    const deps = new Set();
    if (field.conditions?.enabled && Array.isArray(field.conditions.rules)) {
      for (const rule of field.conditions.rules) {
        if (!rule.fieldKey) {
          errors.push(`Field "${field.label || key}" has a conditional rule without a target field.`);
          continue;
        }
        if (rule.fieldKey === key) {
          errors.push(`Field "${field.label || key}" cannot reference itself in a condition.`);
          continue;
        }
        if (!fieldKeys.has(rule.fieldKey)) {
          errors.push(`Field "${field.label || key}" references missing field "${rule.fieldKey}".`);
          continue;
        }
        deps.add(rule.fieldKey);
      }
    }
    adjacency.set(key, [...deps]);
  }

  for (const group of groups) {
    if (group.conditions?.enabled && Array.isArray(group.conditions.rules)) {
      for (const rule of group.conditions.rules) {
        if (!rule.fieldKey || !fieldKeys.has(rule.fieldKey)) {
          errors.push(`Group "${group.name || group.id}" references missing field "${rule.fieldKey || ""}".`);
        }
      }
    }
  }

  // DFS cycle detection
  const visiting = new Set();
  const visited = new Set();
  function hasCycle(node) {
    if (visiting.has(node)) return true;
    if (visited.has(node)) return false;
    visiting.add(node);
    for (const next of adjacency.get(node) || []) {
      if (hasCycle(next)) return true;
    }
    visiting.delete(node);
    visited.add(node);
    return false;
  }

  for (const key of fieldKeys) {
    if (hasCycle(key)) {
      errors.push(`Circular conditional logic detected involving field "${key}".`);
      break;
    }
  }

  return errors;
}
