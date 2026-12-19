import { useState } from "react";
import { useAppBridge } from "@shopify/app-bridge-react";

function ResourceList({ title, items = [], onRemove, emptyText }) {
  return (
    <div className="pc-card pc-card-compact">
      <strong style={{ fontSize: 13, display: "block", marginBottom: 8 }}>
        {title} ({items.length})
      </strong>
      {items.length === 0 ? (
        <div className="pc-help">{emptyText}</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {items.map((item) => (
            <div
              key={item.id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "6px 10px",
                border: "1px solid var(--pc-border)",
                borderRadius: 6,
                background: "#ffffff",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    style={{ width: 32, height: 32, borderRadius: 4, objectFit: "cover" }}
                  />
                ) : (
                  <div
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 4,
                      background: "#f3f4f6",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 14,
                    }}
                  >
                    📦
                  </div>
                )}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {item.title || item.id}
                  </div>
                  <div style={{ fontSize: 11, color: "var(--pc-text-subdued)" }}>
                    {item.id} {item.status ? `· ${item.status}` : ""}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="pc-btn pc-btn-sm pc-btn-danger"
                onClick={() => onRemove(item.id)}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ProductsTab({ optionSet, onUpdate }) {
  const shopify = useAppBridge();
  const [browserModal, setBrowserModal] = useState(null); // { fieldKey, resource: 'products'|'collections' }
  const [catalogItems, setCatalogItems] = useState([]);
  const [catalogQuery, setCatalogQuery] = useState("");
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  const mergeUnique = (existing = [], additions = []) => {
    const map = new Map(existing.map((item) => [item.id, item]));
    for (const item of additions) {
      if (item?.id) map.set(item.id, item);
    }
    return [...map.values()];
  };

  const openFallbackCatalog = async (fieldKey, resource, query = "") => {
    setBrowserModal({ fieldKey, resource });
    setLoadingCatalog(true);
    try {
      const resp = await fetch(
        `/api/shopify/resources?resource=${resource}&query=${encodeURIComponent(query)}&first=25`,
      );
      const data = await resp.json();
      setCatalogItems(data.items || []);
    } catch {
      setCatalogItems([]);
    } finally {
      setLoadingCatalog(false);
    }
  };

  const handlePickResources = async (fieldKey, resourceType) => {
    try {
      if (shopify?.resourcePicker) {
        const selected = await shopify.resourcePicker({
          type: resourceType,
          multiple: true,
        });
        if (Array.isArray(selected) && selected.length > 0) {
          const mapped = selected.map((r) => ({
            id: r.id,
            title: r.title,
            handle: r.handle || "",
            imageUrl: r.images?.[0]?.originalSrc || r.image?.originalSrc || "",
            status: r.status || "ACTIVE",
          }));
          onUpdate({ [fieldKey]: mergeUnique(optionSet[fieldKey], mapped) });
          return;
        }
      }
    } catch {
      // Fallback to GraphQL resource browser modal if App Bridge picker unavailable
    }
    await openFallbackCatalog(fieldKey, resourceType === "collection" ? "collections" : "products");
  };

  const removeFromField = (fieldKey, id) => {
    onUpdate({
      [fieldKey]: (optionSet[fieldKey] || []).filter((item) => item.id !== id),
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div className="pc-card pc-card-compact">
        <strong style={{ fontSize: 13, display: "block", marginBottom: 8 }}>
          Assignment Scope
        </strong>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <input
              type="radio"
              name="assignmentMode"
              checked={optionSet.assignmentMode !== "all"}
              onChange={() => onUpdate({ assignmentMode: "specific" })}
            />
            Specific products &amp; collections
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <input
              type="radio"
              name="assignmentMode"
              checked={optionSet.assignmentMode === "all"}
              onChange={() => onUpdate({ assignmentMode: "all" })}
            />
            All products in store (except excluded products/collections)
          </label>
        </div>
      </div>

      {optionSet.assignmentMode !== "all" && (
        <>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button
              type="button"
              className="pc-btn pc-btn-primary"
              onClick={() => handlePickResources("productAssignments", "product")}
            >
              + Assign Products
            </button>
            <button
              type="button"
              className="pc-btn"
              onClick={() => handlePickResources("collectionAssignments", "collection")}
            >
              + Assign Collections
            </button>
          </div>

          <ResourceList
            title="Assigned Products"
            items={optionSet.productAssignments}
            onRemove={(id) => removeFromField("productAssignments", id)}
            emptyText="No individual products assigned yet."
          />

          <ResourceList
            title="Assigned Collections (Dynamic)"
            items={optionSet.collectionAssignments}
            onRemove={(id) => removeFromField("collectionAssignments", id)}
            emptyText="No collections assigned yet. Products added to assigned collections later automatically inherit this option set."
          />
        </>
      )}

      {/* Exclusions */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <button
          type="button"
          className="pc-btn pc-btn-sm"
          onClick={() => handlePickResources("excludedProducts", "product")}
        >
          + Exclude Products
        </button>
        <button
          type="button"
          className="pc-btn pc-btn-sm"
          onClick={() => handlePickResources("excludedCollections", "collection")}
        >
          + Exclude Collections
        </button>
      </div>

      <ResourceList
        title="Excluded Products"
        items={optionSet.excludedProducts}
        onRemove={(id) => removeFromField("excludedProducts", id)}
        emptyText="No products explicitly excluded."
      />

      <ResourceList
        title="Excluded Collections"
        items={optionSet.excludedCollections}
        onRemove={(id) => removeFromField("excludedCollections", id)}
        emptyText="No collections excluded."
      />

      <div className="pc-card pc-card-compact" style={{ background: "#f9fafb", fontSize: 12 }}>
        <strong>Assignment Precedence Rules:</strong>
        <ol style={{ margin: "6px 0 0", paddingLeft: 18, lineHeight: 1.6, color: "var(--pc-text-subdued)" }}>
          <li>Explicit Product Exclusions always take highest precedence.</li>
          <li>Explicit Product Assignments override Collection Exclusions.</li>
          <li>Collection Exclusions override Collection Assignments &amp; All-Products scope.</li>
          <li>Collection Assignments dynamically match new products added to those collections.</li>
          <li>Duplicate applications of the same option set are prevented automatically.</li>
        </ol>
      </div>

      {/* Fallback Catalog Picker Modal */}
      {browserModal && (
        <div className="pc-modal-backdrop" role="dialog" aria-modal="true">
          <div className="pc-modal" style={{ maxWidth: 640 }}>
            <div
              style={{
                padding: "14px 18px",
                borderBottom: "1px solid var(--pc-border)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <h3 style={{ margin: 0, fontSize: 15 }}>
                Select {browserModal.resource === "collections" ? "Collections" : "Products"}
              </h3>
              <button type="button" className="pc-btn pc-btn-sm" onClick={() => setBrowserModal(null)}>
                Close
              </button>
            </div>
            <div style={{ padding: 14 }}>
              <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                <input
                  className="pc-input"
                  placeholder="Search Shopify catalog..."
                  value={catalogQuery}
                  onChange={(e) => setCatalogQuery(e.target.value)}
                />
                <button
                  type="button"
                  className="pc-btn"
                  onClick={() =>
                    openFallbackCatalog(browserModal.fieldKey, browserModal.resource, catalogQuery)
                  }
                >
                  Search
                </button>
              </div>
              <div style={{ maxHeight: 340, overflowY: "auto", display: "flex", flexDirection: "column", gap: 6 }}>
                {loadingCatalog && <div className="pc-help">Loading from Shopify...</div>}
                {!loadingCatalog && catalogItems.length === 0 && (
                  <div className="pc-help">No catalog items found.</div>
                )}
                {catalogItems.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: 8,
                      border: "1px solid var(--pc-border)",
                      borderRadius: 6,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{item.title}</div>
                      <div className="pc-help">{item.id}</div>
                    </div>
                    <button
                      type="button"
                      className="pc-btn pc-btn-sm pc-btn-primary"
                      onClick={() => {
                        onUpdate({
                          [browserModal.fieldKey]: mergeUnique(optionSet[browserModal.fieldKey], [
                            {
                              id: item.id,
                              title: item.title,
                              handle: item.handle || "",
                              imageUrl: item.imageUrl || "",
                              status: item.status || "ACTIVE",
                            },
                          ]),
                        });
                      }}
                    >
                      Add
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
