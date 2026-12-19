import { evaluateConditions } from "./conditions.js";

const UNIT_TO_CM = {
  mm: 0.1,
  cm: 1,
  in: 2.54,
  ft: 30.48,
  m: 100,
};

export function roundAmount(value, precision = 2, mode = "round") {
  if (!Number.isFinite(value)) return 0;
  const p = Math.min(Math.max(Number(precision) || 0, 0), 4);
  const factor = Math.pow(10, p);
  if (mode === "none") return Number(value.toFixed(p));
  if (mode === "ceil") return Math.ceil(value * factor - 1e-12) / factor;
  if (mode === "floor") return Math.floor(value * factor + 1e-12) / factor;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function formatMoney(amount, currencyCode = "USD", precision = 2, display = "symbol") {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  try {
    const formatted = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currencyCode || "USD",
      minimumFractionDigits: precision,
      maximumFractionDigits: precision,
    }).format(safe);
    if (display === "code") {
      return `${safe.toFixed(precision)} ${currencyCode || "USD"}`;
    }
    if (display === "both") {
      return `${formatted} ${currencyCode || "USD"}`;
    }
    return formatted;
  } catch {
    return `${currencyCode || "USD"} ${safe.toFixed(precision)}`;
  }
}

/**
 * Safe recursive-descent math expression evaluator (no eval / Function).
 * Supports numbers, variables, +, -, *, /, parentheses, and functions: min, max, round, ceil, floor, abs.
 */
export function evaluateFormula(formula, variables = {}) {
  if (typeof formula !== "string" || !formula.trim()) {
    return { valid: false, value: 0, error: "Empty formula" };
  }
  const src = formula.trim();
  if (src.length > 500) {
    return { valid: false, value: 0, error: "Formula too long" };
  }

  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      let dotCount = 0;
      while (i < src.length && /[0-9.]/.test(src[i])) {
        if (src[i] === ".") dotCount++;
        if (dotCount > 1) return { valid: false, value: 0, error: "Invalid number in formula" };
        numStr += src[i++];
      }
      const num = Number(numStr);
      if (!Number.isFinite(num)) return { valid: false, value: 0, error: "Invalid number in formula" };
      tokens.push({ type: "num", value: num });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let ident = "";
      while (i < src.length && /[a-zA-Z0-9_]/.test(src[i])) {
        ident += src[i++];
      }
      tokens.push({ type: "ident", value: ident });
      continue;
    }
    if ("+-*/(),".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i++;
      continue;
    }
    return { valid: false, value: 0, error: `Unexpected character "${ch}" in formula` };
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const FUNCTIONS = {
    min: (...args) => Math.min(...args),
    max: (...args) => Math.max(...args),
    round: (x) => Math.round(x),
    ceil: (x) => Math.ceil(x),
    floor: (x) => Math.floor(x),
    abs: (x) => Math.abs(x),
  };

  function parseExpression() {
    let left = parseTerm();
    while (peek()?.type === "op" && (peek().value === "+" || peek().value === "-")) {
      const op = consume().value;
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parseUnary();
    while (peek()?.type === "op" && (peek().value === "*" || peek().value === "/")) {
      const op = consume().value;
      const right = parseUnary();
      if (op === "/") {
        if (right === 0) throw new Error("Division by zero in formula");
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  }

  function parseUnary() {
    if (peek()?.type === "op" && (peek().value === "+" || peek().value === "-")) {
      const op = consume().value;
      const val = parseUnary();
      return op === "-" ? -val : val;
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new Error("Unexpected end of formula");

    if (tok.type === "num") {
      consume();
      return tok.value;
    }

    if (tok.type === "ident") {
      consume();
      if (peek()?.type === "op" && peek().value === "(") {
        consume(); // (
        const fn = FUNCTIONS[tok.value];
        if (!fn) throw new Error(`Unsupported function "${tok.value}"`);
        const args = [];
        if (!(peek()?.type === "op" && peek().value === ")")) {
          args.push(parseExpression());
          while (peek()?.type === "op" && peek().value === ",") {
            consume();
            args.push(parseExpression());
          }
        }
        if (peek()?.type !== "op" || peek().value !== ")") {
          throw new Error("Missing closing parenthesis");
        }
        consume();
        if (args.length === 0) throw new Error(`Function "${tok.value}" requires arguments`);
        return fn(...args);
      }
      if (Object.prototype.hasOwnProperty.call(variables, tok.value)) {
        const val = Number(variables[tok.value]);
        return Number.isFinite(val) ? val : 0;
      }
      return 0;
    }

    if (tok.type === "op" && tok.value === "(") {
      consume();
      const val = parseExpression();
      if (peek()?.type !== "op" || peek().value !== ")") {
        throw new Error("Missing closing parenthesis");
      }
      consume();
      return val;
    }

    throw new Error(`Unexpected token "${tok.value}"`);
  }

  try {
    const result = parseExpression();
    if (pos < tokens.length) {
      return { valid: false, value: 0, error: "Unexpected trailing tokens in formula" };
    }
    if (!Number.isFinite(result)) {
      return { valid: false, value: 0, error: "Formula resulted in non-finite value" };
    }
    return { valid: true, value: Math.max(0, result), error: null };
  } catch (err) {
    return { valid: false, value: 0, error: err.message };
  }
}

function normalizeChoicePrices(field, rawValue, basePrice) {
  const options = Array.isArray(field.options) ? field.options : [];
  const selectedValues = Array.isArray(rawValue)
    ? rawValue.map(String)
    : rawValue !== undefined && rawValue !== null && String(rawValue) !== ""
      ? [String(rawValue)]
      : [];

  let subtotal = 0;
  const matchedLabels = [];

  for (const val of selectedValues) {
    const opt = options.find((o) => String(o.value) === val || String(o.label) === val);
    if (!opt) continue;
    const rawPrice = Number(opt.price);
    if (!Number.isFinite(rawPrice) || rawPrice < 0) continue;
    const priceType = opt.priceType || "fixed";
    const delta = priceType === "percentage" ? (basePrice * rawPrice) / 100 : rawPrice;
    if (delta > 0) {
      subtotal += delta;
      matchedLabels.push(opt.label || opt.value);
    }
  }

  return { subtotal, matchedLabels };
}

function getDimensionMetrics(field, rawValue) {
  if (!rawValue || typeof rawValue !== "object") {
    return { width: 0, height: 0, depth: 0, area: 0, volume: 0, widthCm: 0, heightCm: 0, areaCm2: 0 };
  }
  const width = Math.max(0, Number(rawValue.width) || 0);
  const height = Math.max(0, Number(rawValue.height) || 0);
  const depth = Math.max(0, Number(rawValue.depth) || 0);
  const unit = rawValue.unit || field.unit || "cm";
  const scale = UNIT_TO_CM[unit] || 1;
  const widthCm = width * scale;
  const heightCm = height * scale;
  const depthCm = depth * scale;
  return {
    width,
    height,
    depth,
    area: width * height,
    volume: width * height * (depth || 1),
    widthCm,
    heightCm,
    areaCm2: widthCm * heightCm,
    volumeCm3: widthCm * heightCm * (depthCm || 1),
  };
}

/**
 * Calculates authoritative customization pricing for an option set given customer selections.
 */
export function calculateOptionSetPrice({
  optionSet,
  values = {},
  baseProductPrice = 0,
  productQuantity = 1,
}) {
  const safeBase = Math.max(0, Number(baseProductPrice) || 0);
  const safeQty = Math.max(1, Number(productQuantity) || 1);
  const calc = optionSet?.calculationSettings || {};
  const precision = Number.isInteger(calc.decimalPrecision) ? calc.decimalPrecision : 2;
  const roundingMode = calc.roundingMode || "round";
  const currencyCode = calc.currencyCode || "USD";

  if (calc.enabled === false) {
    return {
      currencyCode,
      baseProductPrice: safeBase,
      addOnPerUnit: 0,
      addOnTotal: 0,
      estimatedTotal: roundAmount(safeBase * safeQty, precision, roundingMode),
      breakdown: [],
      errors: [],
    };
  }

  const fields = Array.isArray(optionSet?.fields) ? optionSet.fields : [];
  const groups = Array.isArray(optionSet?.groups) ? optionSet.groups : [];
  const groupMap = new Map(groups.map((g) => [g.id, g]));

  const breakdown = [];
  const errors = [];
  let addOnPerUnit = 0;

  let totalChars = 0;
  let totalSelections = 0;
  let totalArea = 0;
  let totalVolume = 0;
  let totalWidth = 0;
  let totalHeight = 0;
  let totalDepth = 0;

  for (const field of fields) {
    const key = field.fieldKey || field.id;
    const group = field.groupId ? groupMap.get(field.groupId) : null;
    if (group && !evaluateConditions(group.conditions, values)) continue;
    if (!evaluateConditions(field.conditions, values)) continue;

    const rawValue = values[key];

    // 1. Choice-based per-option pricing
    if (Array.isArray(field.options) && field.options.length > 0) {
      const { subtotal, matchedLabels } = normalizeChoicePrices(field, rawValue, safeBase);
      const count = Array.isArray(rawValue) ? rawValue.length : rawValue ? 1 : 0;
      totalSelections += count;
      if (subtotal > 0) {
        const rounded = roundAmount(subtotal, precision, roundingMode);
        addOnPerUnit += rounded;
        breakdown.push({
          fieldKey: key,
          label: field.label || key,
          detail: matchedLabels.join(", "),
          amount: rounded,
        });
      }
    }

    // 2. Field-level pricing rule
    const pricing = field.pricing;
    if (!pricing || !pricing.enabled) continue;
    const rate = Number(pricing.amount);
    if (!Number.isFinite(rate) || rate < 0) {
      errors.push(`Invalid pricing rate on field "${field.label || key}".`);
      continue;
    }

    let delta = 0;
    const mode = pricing.mode || "fixed";

    if (field.type === "switch") {
      const isOn = rawValue === true || rawValue === "true" || rawValue === "on";
      if (isOn) {
        delta = mode === "percentage" ? (safeBase * rate) / 100 : rate;
      }
    } else if (field.type === "dimension") {
      const dims = getDimensionMetrics(field, rawValue);
      totalWidth += dims.width;
      totalHeight += dims.height;
      totalDepth += dims.depth;
      totalArea += dims.area;
      totalVolume += dims.volume;

      if (dims.width > 0 && dims.height > 0) {
        if (mode === "width_x_height" || mode === "area") {
          delta = dims.area * rate;
        } else if (mode === "volume") {
          delta = dims.volume * rate;
        } else if (mode === "fixed") {
          delta = rate;
        } else if (mode === "percentage") {
          delta = (safeBase * rate) / 100;
        }
      }
    } else if (field.type === "image_upload" || field.type === "file_upload" || field.type === "multi_file_upload") {
      const files = Array.isArray(rawValue) ? rawValue : rawValue ? [rawValue] : [];
      if (files.length > 0) {
        delta = mode === "per_selection" ? files.length * rate : rate;
      }
    } else if (field.type === "number" || field.type === "range" || field.type === "quantity_selector") {
      const numVal = Number(rawValue);
      if (Number.isFinite(numVal) && numVal > 0) {
        if (mode === "per_unit" || mode === "quantity") {
          delta = numVal * rate;
        } else if (mode === "fixed") {
          delta = rate;
        } else if (mode === "percentage") {
          delta = (safeBase * rate) / 100;
        }
      }
    } else {
      const textVal = rawValue === null || rawValue === undefined ? "" : String(rawValue).trim();
      if (textVal.length > 0) {
        totalChars += textVal.length;
        if (mode === "per_character") {
          delta = textVal.length * rate;
        } else if (mode === "percentage") {
          delta = (safeBase * rate) / 100;
        } else if (mode === "fixed") {
          delta = rate;
        }
      }
    }

    if (Number.isFinite(delta) && delta > 0) {
      const rounded = roundAmount(delta, precision, roundingMode);
      addOnPerUnit += rounded;
      breakdown.push({
        fieldKey: key,
        label: field.label || key,
        detail: mode.replace(/_/g, " "),
        amount: rounded,
      });
    }
  }

  // 3. Conditional pricing rules at option-set level
  if (Array.isArray(calc.conditionalRules)) {
    for (const condRule of calc.conditionalRules) {
      if (!condRule?.enabled) continue;
      if (evaluateConditions(condRule.conditions, values)) {
        const amt = Number(condRule.amount) || 0;
        const delta =
          condRule.priceType === "percentage" ? (safeBase * amt) / 100 : amt;
        if (Number.isFinite(delta) && delta > 0) {
          const rounded = roundAmount(delta, precision, roundingMode);
          addOnPerUnit += rounded;
          breakdown.push({
            fieldKey: "_conditional",
            label: condRule.label || "Conditional surcharge",
            detail: "rule",
            amount: rounded,
          });
        }
      }
    }
  }

  // 4. Optional formula-based calculation
  if (calc.formulaEnabled && calc.formula) {
    const formulaRes = evaluateFormula(calc.formula, {
      basePrice: safeBase,
      qty: safeQty,
      chars: totalChars,
      selections: totalSelections,
      width: totalWidth,
      height: totalHeight,
      depth: totalDepth,
      area: totalArea,
      volume: totalVolume,
      currentAddOn: addOnPerUnit,
    });
    if (!formulaRes.valid) {
      errors.push(`Pricing formula error: ${formulaRes.error}`);
    } else if (formulaRes.value > 0) {
      const rounded = roundAmount(formulaRes.value, precision, roundingMode);
      addOnPerUnit += rounded;
      breakdown.push({
        fieldKey: "_formula",
        label: "Custom formula pricing",
        detail: calc.formula,
        amount: rounded,
      });
    }
  }

  // Clamp min/max limits
  if (calc.minPriceLimit !== null && calc.minPriceLimit !== undefined && calc.minPriceLimit !== "") {
    const minLim = Number(calc.minPriceLimit);
    if (Number.isFinite(minLim) && addOnPerUnit > 0 && addOnPerUnit < minLim) {
      addOnPerUnit = minLim;
    }
  }
  if (calc.maxPriceLimit !== null && calc.maxPriceLimit !== undefined && calc.maxPriceLimit !== "") {
    const maxLim = Number(calc.maxPriceLimit);
    if (Number.isFinite(maxLim) && addOnPerUnit > maxLim) {
      addOnPerUnit = maxLim;
    }
  }

  addOnPerUnit = roundAmount(Math.max(0, addOnPerUnit), precision, roundingMode);
  const addOnTotal = roundAmount(addOnPerUnit * safeQty, precision, roundingMode);
  const estimatedTotal = roundAmount((safeBase + addOnPerUnit) * safeQty, precision, roundingMode);

  return {
    currencyCode,
    baseProductPrice: safeBase,
    addOnPerUnit,
    addOnTotal,
    estimatedTotal,
    breakdown,
    errors,
  };
}
