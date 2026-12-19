import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "fs";
import path from "path";

const extensionScript = fs.readFileSync(
  path.resolve(process.cwd(), "extensions/product-options-theme/assets/product-options.js"),
  "utf8",
);

describe("Storefront Theme Extension Runtime", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    delete window.__PC_CUSTOMIZER_INIT__;
    sessionStorage.clear();
  });

  it("renders matched option set, handles conditional fields, validates via proxy, and submits cart line items", async () => {
    const configPayload = {
      ok: true,
      enabled: true,
      cartSettings: { priceDisplayMode: "linked_variant", addonVariantId: "999888" },
      optionSets: [
        {
          id: "os_1",
          name: "Custom Mug",
          priority: 1,
          assignmentMode: "specific",
          productAssignments: [{ id: "gid://shopify/Product/111" }],
          calculationSettings: { enabled: true, pricingMode: "linked_variant" },
          fields: [
            {
              id: "f_wrap",
              fieldKey: "f_wrap",
              type: "switch",
              label: "Gift Wrap",
              defaultValue: false,
              pricing: { enabled: true, mode: "fixed", amount: 4 },
            },
            {
              id: "f_note",
              fieldKey: "f_note",
              type: "text",
              label: "Gift Note",
              required: true,
              conditions: {
                enabled: true,
                match: "all",
                rules: [{ fieldKey: "f_wrap", operator: "equals", value: "true" }],
              },
            },
          ],
          groups: [],
        },
      ],
    };

    const fetchMock = vi.fn(async (url) => {
      if (String(url).includes("/config")) {
        return { ok: true, json: async () => configPayload };
      }
      if (String(url).includes("/calculate")) {
        return {
          ok: true,
          json: async () => ({
            ok: true,
            valid: true,
            addOnPerUnit: 4,
            pricingAppliedInCart: true,
            addonItems: [{ variantId: "999888", quantity: 1, label: "Custom Mug add-on" }],
          }),
        };
      }
      if (String(url).includes("/cart/add.js")) {
        return { ok: true, json: async () => ({ items: [] }) };
      }
      return { ok: true, json: async () => ({ ok: true }) };
    });
    global.fetch = fetchMock;

    document.body.innerHTML = `
      <section class="shopify-section">
        <div class="pc-ext-root" data-pc-heading="Personalize">
          <script type="application/json" class="pc-ext-context-json">
            ${JSON.stringify({
              shop: "demo.myshopify.com",
              currency: "USD",
              productId: 111,
              productTitle: "Ceramic Mug",
              collectionIds: "",
              selectedVariantId: 222,
              basePriceCents: 2500,
              proxyBase: "/apps/customizer",
              shopConfig: null,
            })}
          </script>
          <div class="pc-ext-mount"></div>
        </div>
        <form action="/cart/add" method="post">
          <input type="hidden" name="id" value="222" />
          <input type="number" name="quantity" value="1" />
          <button type="submit">Add to cart</button>
        </form>
      </section>
    `;

    // Execute extension script
    new Function(extensionScript)();
    // Wait for config fetch microtasks
    await new Promise((r) => setTimeout(r, 20));

    expect(document.querySelector(".pc-ext-mount").textContent).toContain("Gift Wrap");
    expect(document.querySelector(".pc-ext-mount").textContent).not.toContain("Gift Note");

    // Toggle Gift Wrap switch -> Gift Note appears
    const switchEl = document.querySelector('.pc-ext-mount input[type="checkbox"]');
    switchEl.checked = true;
    switchEl.dispatchEvent(new Event("change", { bubbles: true }));
    expect(document.querySelector(".pc-ext-mount").textContent).toContain("Gift Note");

    // Enter Gift Note
    const noteEl = document.querySelector('.pc-ext-mount input[type="text"]');
    noteEl.value = "Happy Birthday!";
    noteEl.dispatchEvent(new Event("change", { bubbles: true }));

    // Submit form -> verify /calculate & /cart/add.js payloads
    const form = document.querySelector('form[action="/cart/add"]');
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 30));

    const cartCall = fetchMock.mock.calls.find(([u]) => String(u).includes("/cart/add.js"));
    expect(cartCall).toBeTruthy();
    const cartBody = JSON.parse(cartCall[1].body);
    expect(cartBody.items).toHaveLength(2);
    expect(cartBody.items[0].id).toBe(222);
    expect(cartBody.items[0].properties["Gift Note"]).toBe("Happy Birthday!");
    expect(cartBody.items[1].id).toBe(999888);
  });
});
