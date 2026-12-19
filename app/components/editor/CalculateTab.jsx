import { DEFAULT_CALCULATION_SETTINGS } from "../../constants/defaults.js";
import { evaluateFormula } from "../../utils/pricing.js";

export default function CalculateTab({ optionSet, onUpdate, proxyBasePath = "/apps/customizer" }) {
  const calc = {
    ...DEFAULT_CALCULATION_SETTINGS,
    ...(optionSet.calculationSettings || {}),
  };

  const update = (patch) =>
    onUpdate({ calculationSettings: { ...calc, ...patch } });

  const fields = (optionSet.fields || []).filter((f) => f.type !== "divider" && f.type !== "heading");
  const formulaPreview =
    calc.formulaEnabled && calc.formula
      ? evaluateFormula(calc.formula, {
          basePrice: 100,
          qty: 1,
          chars: 10,
          selections: 2,
          width: 10,
          height: 20,
          depth: 1,
          area: 200,
          volume: 200,
          currentAddOn: 0,
        })
      : null;

  const addConditionalRule = () => {
    const firstKey = fields[0]?.fieldKey || fields[0]?.id || "";
    const next = [
      ...(calc.conditionalRules || []),
      {
        id: `crule_${Date.now()}`,
        label: "Custom Surcharge",
        enabled: true,
        priceType: "fixed",
        amount: 5,
        conditions: {
          enabled: true,
          match: "all",
          rules: firstKey ? [{ fieldKey: firstKey, operator: "is_not_empty", value: "" }] : [],
        },
      },
    ];
    update({ conditionalRules: next });
  };

  const updateCondRule = (idx, patch) => {
    const next = [...(calc.conditionalRules || [])];
    next[idx] = { ...next[idx], ...patch };
    update({ conditionalRules: next });
  };

  const removeCondRule = (idx) => {
    update({ conditionalRules: (calc.conditionalRules || []).filter((_, i) => i !== idx) });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div className="pc-card pc-card-compact">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 14, marginBottom: 12 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 700 }}>
            <input
              type="checkbox"
              checked={calc.enabled !== false}
              onChange={(e) => update({ enabled: e.target.checked })}
            />
            Enable Pricing Engine
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={calc.showPriceBreakdown !== false}
              onChange={(e) => update({ showPriceBreakdown: e.target.checked })}
            />
            Show itemized price breakdown
          </label>
        </div>

        <div className="pc-grid-3">
          <label className="pc-field">
            <span className="pc-label">Currency Code</span>
            <input
              className="pc-input"
              value={calc.currencyCode || "USD"}
              onChange={(e) => update({ currencyCode: e.target.value.toUpperCase().slice(0, 3) })}
            />
          </label>
          <label className="pc-field">
            <span className="pc-label">Decimal Precision</span>
            <select
              className="pc-select"
              value={calc.decimalPrecision ?? 2}
              onChange={(e) => update({ decimalPrecision: Number(e.target.value) })}
            >
              <option value={0}>0 decimals</option>
              <option value={2}>2 decimals</option>
              <option value={3}>3 decimals</option>
            </select>
          </label>
          <label className="pc-field">
            <span className="pc-label">Rounding Rule</span>
            <select
              className="pc-select"
              value={calc.roundingMode || "round"}
              onChange={(e) => update({ roundingMode: e.target.value })}
            >
              <option value="round">Standard Round</option>
              <option value="ceil">Round Up (Ceil)</option>
              <option value="floor">Round Down (Floor)</option>
              <option value="none">No Extra Rounding</option>
            </select>
          </label>
          <label className="pc-field">
            <span className="pc-label">Min Add-On Price</span>
            <input
              type="number"
              min="0"
              step="0.01"
              className="pc-input"
              value={calc.minPriceLimit ?? ""}
              onChange={(e) =>
                update({ minPriceLimit: e.target.value === "" ? null : Number(e.target.value) })
              }
            />
          </label>
          <label className="pc-field">
            <span className="pc-label">Max Add-On Price</span>
            <input
              type="number"
              min="0"
              step="0.01"
              className="pc-input"
              value={calc.maxPriceLimit ?? ""}
              onChange={(e) =>
                update({ maxPriceLimit: e.target.value === "" ? null : Number(e.target.value) })
              }
            />
          </label>
        </div>
      </div>

      {/* Checkout Mechanism Transparency */}
      <div className="pc-card pc-card-compact">
        <strong style={{ fontSize: 13, display: "block", marginBottom: 8 }}>
          Shopify Cart &amp; Checkout Pricing Mode
        </strong>
        <div className="pc-grid-2">
          <label className="pc-field">
            <span className="pc-label">Mode</span>
            <select
              className="pc-select"
              value={calc.pricingMode || "estimate"}
              onChange={(e) => update({ pricingMode: e.target.value })}
            >
              <option value="estimate">Display-Only Estimate (Line-item property summary)</option>
              <option value="linked_variant">
                Charge in Checkout via Linked Shopify Add-On Variant
              </option>
            </select>
          </label>
          {calc.pricingMode === "linked_variant" && (
            <label className="pc-field">
              <span className="pc-label">Override Add-On Variant GID (optional)</span>
              <input
                className="pc-input"
                placeholder="Uses Store Cart Setting if blank"
                value={calc.linkedAddonVariantId || ""}
                onChange={(e) => update({ linkedAddonVariantId: e.target.value })}
              />
            </label>
          )}
        </div>
        <div className="pc-help">
          All customization pricing is recalculated and revalidated server-side via <code>{proxyBasePath}/calculate</code> before cart submission.
        </div>
      </div>

      {/* Formula-based Calculations */}
      <div className="pc-card pc-card-compact">
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 700 }}>
          <input
            type="checkbox"
            checked={Boolean(calc.formulaEnabled)}
            onChange={(e) => update({ formulaEnabled: e.target.checked })}
          />
          Enable Formula-Based Calculation
        </label>
        {calc.formulaEnabled && (
          <div style={{ marginTop: 10 }}>
            <label className="pc-field">
              <span className="pc-label">Formula Expression</span>
              <input
                className="pc-input"
                placeholder="e.g. area * 0.05 + chars * 0.25"
                value={calc.formula || ""}
                onChange={(e) => update({ formula: e.target.value })}
              />
              <span className="pc-help">
                Variables: <code>basePrice</code>, <code>qty</code>, <code>chars</code>,{" "}
                <code>selections</code>, <code>width</code>, <code>height</code>, <code>depth</code>,{" "}
                <code>area</code>, <code>volume</code>, <code>currentAddOn</code>. Functions:{" "}
                <code>min</code>, <code>max</code>, <code>round</code>, <code>ceil</code>, <code>floor</code>, <code>abs</code>.
              </span>
            </label>
            {formulaPreview && (
              <div
                style={{
                  fontSize: 12,
                  color: formulaPreview.valid ? "var(--pc-success)" : "var(--pc-critical)",
                }}
              >
                {formulaPreview.valid
                  ? `Sample test (10×20 area, 10 chars, $100 base): +$${formulaPreview.value.toFixed(2)}`
                  : `Formula error: ${formulaPreview.error}`}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Conditional Pricing Rules */}
      <div className="pc-card pc-card-compact">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <strong style={{ fontSize: 13 }}>Conditional Surcharge Rules ({(calc.conditionalRules || []).length})</strong>
          <button type="button" className="pc-btn pc-btn-sm" onClick={addConditionalRule} disabled={fields.length === 0}>
            + Add Conditional Price
          </button>
        </div>
        {(calc.conditionalRules || []).map((rule, idx) => (
          <div
            key={rule.id || idx}
            style={{
              padding: 10,
              border: "1px solid var(--pc-border)",
              borderRadius: 6,
              marginBottom: 8,
              background: "#ffffff",
            }}
          >
            <div style={{ display: "grid", gridTemplateColumns: "1fr 110px 90px 28px", gap: 6, marginBottom: 6 }}>
              <input
                className="pc-input"
                value={rule.label || ""}
                onChange={(e) => updateCondRule(idx, { label: e.target.value })}
              />
              <select
                className="pc-select"
                value={rule.priceType || "fixed"}
                onChange={(e) => updateCondRule(idx, { priceType: e.target.value })}
              >
                <option value="fixed">Fixed ($)</option>
                <option value="percentage">Percent (%)</option>
              </select>
              <input
                type="number"
                step="0.01"
                min="0"
                className="pc-input"
                value={rule.amount ?? 0}
                onChange={(e) => updateCondRule(idx, { amount: Number(e.target.value) || 0 })}
              />
              <button
                type="button"
                className="pc-btn pc-btn-sm pc-btn-danger"
                onClick={() => removeCondRule(idx)}
              >
                ✕
              </button>
            </div>
            {rule.conditions?.rules?.[0] && fields.length > 0 && (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 120px 1fr", gap: 6 }}>
                <select
                  className="pc-select"
                  value={rule.conditions.rules[0].fieldKey || ""}
                  onChange={(e) =>
                    updateCondRule(idx, {
                      conditions: {
                        ...rule.conditions,
                        rules: [{ ...rule.conditions.rules[0], fieldKey: e.target.value }],
                      },
                    })
                  }
                >
                  {fields.map((f) => (
                    <option key={f.id} value={f.fieldKey || f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
                <select
                  className="pc-select"
                  value={rule.conditions.rules[0].operator || "equals"}
                  onChange={(e) =>
                    updateCondRule(idx, {
                      conditions: {
                        ...rule.conditions,
                        rules: [{ ...rule.conditions.rules[0], operator: e.target.value }],
                      },
                    })
                  }
                >
                  <option value="equals">equals</option>
                  <option value="not_equals">not equals</option>
                  <option value="is_not_empty">is not empty</option>
                  <option value="contains">contains</option>
                </select>
                <input
                  className="pc-input"
                  placeholder="Target value"
                  value={rule.conditions.rules[0].value || ""}
                  onChange={(e) =>
                    updateCondRule(idx, {
                      conditions: {
                        ...rule.conditions,
                        rules: [{ ...rule.conditions.rules[0], value: e.target.value }],
                      },
                    })
                  }
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
