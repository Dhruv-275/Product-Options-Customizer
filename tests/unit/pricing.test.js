import { describe, expect, it } from "vitest";
import {
  calculateOptionSetPrice,
  evaluateFormula,
  formatMoney,
  roundAmount,
} from "../../app/utils/pricing.js";

describe("Pricing Engine", () => {
  it("calculates fixed, percentage, per-character, per-selection, and choice prices", () => {
    const optionSet = {
      calculationSettings: { enabled: true, currencyCode: "USD", decimalPrecision: 2 },
      fields: [
        {
          id: "engraving",
          fieldKey: "engraving",
          type: "text",
          label: "Engraving",
          pricing: { enabled: true, mode: "per_character", amount: 0.5 },
        },
        {
          id: "wrap",
          fieldKey: "wrap",
          type: "switch",
          label: "Gift Wrap",
          pricing: { enabled: true, mode: "fixed", amount: 3 },
        },
        {
          id: "material",
          fieldKey: "material",
          type: "radio",
          label: "Material",
          options: [
            { id: "m1", label: "Standard", value: "Standard", price: 0, priceType: "fixed" },
            { id: "m2", label: "Premium", value: "Premium", price: 10, priceType: "percentage" },
          ],
        },
        {
          id: "files",
          fieldKey: "files",
          type: "multi_file_upload",
          label: "Files",
          pricing: { enabled: true, mode: "per_selection", amount: 2 },
        },
      ],
    };

    const res = calculateOptionSetPrice({
      optionSet,
      values: {
        engraving: "Alex", // 4 chars * 0.5 = 2
        wrap: true, // +3
        material: "Premium", // 10% of 100 = 10
        files: ["a.png", "b.png"], // 2 * 2 = 4
      },
      baseProductPrice: 100,
      productQuantity: 2,
    });

    expect(res.addOnPerUnit).toBe(19);
    expect(res.addOnTotal).toBe(38);
    expect(res.estimatedTotal).toBe(238);
    expect(res.breakdown).toHaveLength(4);
  });

  it("calculates width x height area pricing and volume pricing accurately", () => {
    const optionSet = {
      calculationSettings: { enabled: true, currencyCode: "USD", decimalPrecision: 2 },
      fields: [
        {
          id: "banner",
          fieldKey: "banner",
          type: "dimension",
          label: "Banner Size",
          unit: "cm",
          pricing: { enabled: true, mode: "area", amount: 0.5 },
        },
        {
          id: "crate",
          fieldKey: "crate",
          type: "dimension",
          label: "Crate Volume",
          unit: "cm",
          showDepth: true,
          pricing: { enabled: true, mode: "volume", amount: 0.1 },
        },
      ],
    };

    const res = calculateOptionSetPrice({
      optionSet,
      values: {
        banner: { width: 10, height: 20, unit: "cm" }, // 200 * 0.5 = 100
        crate: { width: 2, height: 5, depth: 3, unit: "cm" }, // 30 * 0.1 = 3
      },
      baseProductPrice: 100,
      productQuantity: 1,
    });

    expect(res.addOnPerUnit).toBe(103);
    expect(res.estimatedTotal).toBe(203);
  });

  it("applies conditional pricing rules, formulas, rounding, and min/max clamping", () => {
    const optionSet = {
      calculationSettings: {
        enabled: true,
        decimalPrecision: 2,
        roundingMode: "ceil",
        minPriceLimit: 10,
        maxPriceLimit: 50,
        formulaEnabled: true,
        formula: "round(width * height * 0.05) + min(qty, 5)",
        conditionalRules: [
          {
            id: "rush",
            label: "Rush Fee",
            enabled: true,
            priceType: "fixed",
            amount: 12.341,
            conditions: {
              enabled: true,
              match: "all",
              rules: [{ fieldKey: "rush", operator: "equals", value: "yes" }],
            },
          },
        ],
      },
      fields: [
        { id: "rush", fieldKey: "rush", type: "text", label: "Rush" },
        { id: "dims", fieldKey: "dims", type: "dimension", label: "Dims", pricing: { enabled: true, mode: "area", amount: 0 } },
      ],
    };

    const res = calculateOptionSetPrice({
      optionSet,
      values: { rush: "yes", dims: { width: 10, height: 20 } },
      baseProductPrice: 50,
      productQuantity: 2,
    });
    // Rush: 12.35 (ceil) + formula: round(200*0.05)=10 + min(2,5)=2 => 24.35
    expect(res.addOnPerUnit).toBe(24.35);

    const clampedMax = calculateOptionSetPrice({
      optionSet: {
        ...optionSet,
        calculationSettings: { ...optionSet.calculationSettings, maxPriceLimit: 15 },
      },
      values: { rush: "yes", dims: { width: 10, height: 20 } },
      baseProductPrice: 50,
      productQuantity: 1,
    });
    expect(clampedMax.addOnPerUnit).toBe(15);
  });

  it("handles zero, negative, and invalid formula edge cases safely", () => {
    expect(evaluateFormula("10 / 0").valid).toBe(false);
    expect(evaluateFormula("process.exit(1)").valid).toBe(false);
    expect(evaluateFormula("max(5, 10) * 2").value).toBe(20);
    expect(roundAmount(NaN, 2)).toBe(0);
    expect(roundAmount(1.234, 2, "floor")).toBe(1.23);
    expect(roundAmount(1.231, 2, "ceil")).toBe(1.24);
    expect(formatMoney(19.5, "USD", 2, "symbol")).toBe("$19.50");
    expect(formatMoney(19.5, "USD", 2, "code")).toBe("19.50 USD");
  });
});
