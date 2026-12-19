import { describe, expect, it } from "vitest";
import {
  doesOptionSetMatchProduct,
  resolveOptionSetsForProduct,
} from "../../app/utils/assignments.js";

describe("Assignment Precedence & Deduplication", () => {
  const productA = "gid://shopify/Product/101";
  const colSummer = "gid://shopify/Collection/201";
  const colExcluded = "gid://shopify/Collection/202";

  it("respects explicit product exclusions above everything else", () => {
    const os = {
      _id: "os1",
      assignmentMode: "all",
      productAssignments: [{ id: productA }],
      collectionAssignments: [{ id: colSummer }],
      excludedProducts: [{ id: productA }],
    };
    const res = doesOptionSetMatchProduct(os, productA, [colSummer]);
    expect(res.matched).toBe(false);
    expect(res.reason).toBe("excluded_product");
  });

  it("gives explicit product assignment precedence over collection exclusions", () => {
    const os = {
      _id: "os2",
      assignmentMode: "specific",
      productAssignments: [{ id: productA }],
      excludedCollections: [{ id: colExcluded }],
    };
    const res = doesOptionSetMatchProduct(os, productA, [colExcluded]);
    expect(res.matched).toBe(true);
    expect(res.reason).toBe("explicit_product");
  });

  it("excludes product if its collection is excluded and not explicitly product-assigned", () => {
    const os = {
      _id: "os3",
      assignmentMode: "all",
      collectionAssignments: [{ id: colSummer }],
      excludedCollections: [{ id: colExcluded }],
    };
    const res = doesOptionSetMatchProduct(os, productA, [colSummer, colExcluded]);
    expect(res.matched).toBe(false);
    expect(res.reason).toBe("excluded_collection");
  });

  it("matches dynamic collection assignments and deduplicates/sorts by priority", () => {
    const sets = [
      {
        _id: "os_low_prio",
        priority: 50,
        assignmentMode: "all",
        updatedAt: "2026-01-01T00:00:00Z",
      },
      {
        _id: "os_high_prio",
        priority: 10,
        assignmentMode: "specific",
        collectionAssignments: [{ id: colSummer }],
        updatedAt: "2026-01-02T00:00:00Z",
      },
      {
        _id: "os_high_prio", // duplicate ID
        priority: 10,
        assignmentMode: "all",
        updatedAt: "2026-01-02T00:00:00Z",
      },
    ];

    const resolved = resolveOptionSetsForProduct(sets, "101", ["201"]);
    expect(resolved).toHaveLength(2);
    expect(resolved[0]._id).toBe("os_high_prio");
    expect(resolved[1]._id).toBe("os_low_prio");
  });
});
