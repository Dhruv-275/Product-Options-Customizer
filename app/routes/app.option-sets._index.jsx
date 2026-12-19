import { useEffect, useState } from "react";
import { Link, useFetcher, useLoaderData, useNavigate } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import {
  bulkOptionSetAction,
  deleteOptionSet,
  duplicateOptionSet,
  listOptionSets,
  updateOptionSetStatus,
} from "../services/optionSetService.server";
import OptionSetPreviewRenderer from "../components/OptionSetPreviewRenderer.jsx";

export const loader = async ({ request }) => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);
  const search = url.searchParams.get("search") || "";
  const filter = url.searchParams.get("filter") || "all";
  const sort = url.searchParams.get("sort") || "updated_desc";
  const page = Number(url.searchParams.get("page") || 1);

  const data = await listOptionSets(session.shop, {
    search,
    filter,
    sort,
    page,
    pageSize: 15,
  });

  return {
    shop: session.shop,
    data,
    filters: { search, filter, sort, page },
  };
};

export const action = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const body = await request.json().catch(() => ({}));
  const intent = body.intent;

  try {
    if (intent === "duplicate") {
      const copy = await duplicateOptionSet(session.shop, body.id);
      return Response.json({ ok: true, message: `Duplicated "${copy.name}"`, optionSet: copy });
    }
    if (intent === "delete") {
      await deleteOptionSet(session.shop, body.id, admin);
      return Response.json({ ok: true, message: "Option set deleted" });
    }
    if (intent === "status") {
      const updated = await updateOptionSetStatus(session.shop, body.id, body.status, admin);
      return Response.json({
        ok: true,
        message: `Option set "${updated.name}" is now ${updated.status}`,
      });
    }
    if (intent === "bulk") {
      const res = await bulkOptionSetAction(session.shop, body.ids, body.bulkAction, admin);
      const errCount = res.errors?.length || 0;
      const msg =
        errCount > 0
          ? `Updated ${res.affected} option set(s); ${errCount} could not be activated (check required fields).`
          : `Bulk action completed (${res.affected} option set(s) affected).`;
      return Response.json({ ok: true, message: msg });
    }
    return Response.json({ ok: false, error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    return Response.json({ ok: false, error: err.message }, { status: 400 });
  }
};

const FILTER_TABS = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "draft", label: "Draft" },
  { id: "disabled", label: "Disabled" },
  { id: "product_assigned", label: "Product Assigned" },
  { id: "collection_assigned", label: "Collection Assigned" },
];

export default function OptionSetsPage() {
  const { data, filters } = useLoaderData();
  const fetcher = useFetcher();
  const navigate = useNavigate();
  const shopify = useAppBridge();

  const [searchText, setSearchText] = useState(filters.search);
  const [selectedIds, setSelectedIds] = useState([]);
  const [confirmDelete, setConfirmDelete] = useState(null); // { mode: 'single'|'bulk', id?, name? }
  const [previewOptionSet, setPreviewOptionSet] = useState(null);

  useEffect(() => {
    if (fetcher.data?.ok && fetcher.data.message) {
      shopify.toast.show(fetcher.data.message);
      setSelectedIds([]);
      setConfirmDelete(null);
    } else if (fetcher.data?.error) {
      shopify.toast.show(fetcher.data.error, { isError: true });
    }
  }, [fetcher.data, shopify]);

  // Debounced backend search
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchText !== filters.search) {
        const params = new URLSearchParams();
        if (searchText.trim()) params.set("search", searchText.trim());
        params.set("filter", filters.filter);
        params.set("sort", filters.sort);
        navigate(`/app/option-sets?${params.toString()}`);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [searchText, filters.search, filters.filter, filters.sort, navigate]);

  const updateQuery = (patch) => {
    const params = new URLSearchParams();
    const s = patch.search ?? searchText;
    const f = patch.filter ?? filters.filter;
    const so = patch.sort ?? filters.sort;
    const p = patch.page ?? 1;
    if (s.trim()) params.set("search", s.trim());
    params.set("filter", f);
    params.set("sort", so);
    params.set("page", String(p));
    navigate(`/app/option-sets?${params.toString()}`);
  };

  const items = data.items || [];
  const allSelected = items.length > 0 && selectedIds.length === items.length;

  const toggleSelectAll = (checked) => {
    setSelectedIds(checked ? items.map((i) => i.id) : []);
  };

  const toggleSelectOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const submitAction = (payload) => {
    fetcher.submit(JSON.stringify(payload), {
      method: "POST",
      encType: "application/json",
    });
  };

  return (
    <s-page heading="Option Sets">
      <s-button
        slot="primary-action"
        variant="primary"
        onClick={() => navigate("/app/option-sets/templates")}
      >
        Create Option Set
      </s-button>

      <s-section>
        <div className="pc-card">
          {/* Filter Tabs */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
            {FILTER_TABS.map((tab) => {
              const count = data.counts?.[tab.id];
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`pc-btn pc-btn-sm ${filters.filter === tab.id ? "pc-btn-primary" : ""}`}
                  onClick={() => updateQuery({ filter: tab.id, page: 1 })}
                >
                  {tab.label}
                  {count !== undefined ? ` (${count})` : ""}
                </button>
              );
            })}
          </div>

          {/* Search & Sort Controls */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "space-between", marginBottom: 14 }}>
            <input
              type="search"
              className="pc-input"
              style={{ maxWidth: 340 }}
              placeholder="Search option sets by name or description..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <label htmlFor="os-sort" style={{ fontSize: 12, color: "var(--pc-text-subdued)" }}>
                Sort by:
              </label>
              <select
                id="os-sort"
                className="pc-select"
                style={{ width: 190 }}
                value={filters.sort}
                onChange={(e) => updateQuery({ sort: e.target.value, page: 1 })}
              >
                <option value="updated_desc">Last Updated (Newest)</option>
                <option value="updated_asc">Last Updated (Oldest)</option>
                <option value="created_desc">Created Date (Newest)</option>
                <option value="name_asc">Name (A → Z)</option>
                <option value="priority_asc">Priority Order</option>
              </select>
            </div>
          </div>

          {/* Bulk Action Bar */}
          {selectedIds.length > 0 && (
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 8,
                padding: "8px 12px",
                marginBottom: 12,
                background: "#eef2ff",
                borderRadius: 8,
                fontSize: 13,
              }}
            >
              <strong>{selectedIds.length} selected</strong>
              <button
                type="button"
                className="pc-btn pc-btn-sm"
                onClick={() =>
                  submitAction({ intent: "bulk", ids: selectedIds, bulkAction: "activate" })
                }
              >
                Activate Selected
              </button>
              <button
                type="button"
                className="pc-btn pc-btn-sm"
                onClick={() =>
                  submitAction({ intent: "bulk", ids: selectedIds, bulkAction: "disable" })
                }
              >
                Deactivate Selected
              </button>
              <button
                type="button"
                className="pc-btn pc-btn-sm pc-btn-danger"
                onClick={() => setConfirmDelete({ mode: "bulk" })}
              >
                Delete Selected
              </button>
            </div>
          )}

          {/* Resource Table or Empty State */}
          {items.length === 0 ? (
            <div style={{ textAlign: "center", padding: "36px 16px" }}>
              <h3 style={{ margin: "0 0 6px", fontSize: 16 }}>No option sets found</h3>
              <p className="pc-help" style={{ marginBottom: 16 }}>
                Create a new option set from our 18+ ready-to-use templates or start from scratch.
              </p>
              <Link to="/app/option-sets/templates" className="pc-btn pc-btn-primary">
                Create Option Set
              </Link>
            </div>
          ) : (
            <div className="pc-table-wrap">
              <table className="pc-table">
                <thead>
                  <tr>
                    <th style={{ width: 32 }}>
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={(e) => toggleSelectAll(e.target.checked)}
                        aria-label="Select all option sets"
                      />
                    </th>
                    <th>Option Set Name</th>
                    <th>Status</th>
                    <th>Fields</th>
                    <th>Products</th>
                    <th>Collections</th>
                    <th>Priority</th>
                    <th>Updated</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((os) => (
                    <tr key={os.id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(os.id)}
                          onChange={() => toggleSelectOne(os.id)}
                          aria-label={`Select ${os.name}`}
                        />
                      </td>
                      <td>
                        <Link
                          to={`/app/option-sets/${os.id}`}
                          style={{ fontWeight: 600, color: "var(--pc-text)", textDecoration: "none" }}
                        >
                          {os.name}
                        </Link>
                        <div className="pc-help">
                          Created {new Date(os.createdAt).toLocaleDateString()}
                        </div>
                      </td>
                      <td>
                        <span className={`pc-badge pc-badge-${os.status}`}>
                          {os.status.charAt(0).toUpperCase() + os.status.slice(1)}
                        </span>
                      </td>
                      <td>{os.fieldsCount}</td>
                      <td>{os.assignmentMode === "all" ? "All" : os.assignedProductsCount}</td>
                      <td>{os.assignedCollectionsCount}</td>
                      <td>{os.priority ?? 100}</td>
                      <td>{new Date(os.updatedAt).toLocaleDateString()}</td>
                      <td>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                          <Link to={`/app/option-sets/${os.id}`} className="pc-btn pc-btn-sm">
                            Edit
                          </Link>
                          <button
                            type="button"
                            className="pc-btn pc-btn-sm"
                            onClick={() => setPreviewOptionSet(os)}
                          >
                            Preview
                          </button>
                          <button
                            type="button"
                            className="pc-btn pc-btn-sm"
                            onClick={() => submitAction({ intent: "duplicate", id: os.id })}
                          >
                            Duplicate
                          </button>
                          <button
                            type="button"
                            className="pc-btn pc-btn-sm"
                            onClick={() =>
                              submitAction({
                                intent: "status",
                                id: os.id,
                                status: os.status === "active" ? "disabled" : "active",
                              })
                            }
                          >
                            {os.status === "active" ? "Deactivate" : "Activate"}
                          </button>
                          <button
                            type="button"
                            className="pc-btn pc-btn-sm pc-btn-danger"
                            onClick={() =>
                              setConfirmDelete({ mode: "single", id: os.id, name: os.name })
                            }
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {data.totalPages > 1 && (
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginTop: 14,
                fontSize: 13,
              }}
            >
              <span>
                Page {data.page} of {data.totalPages} ({data.total} total)
              </span>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="pc-btn pc-btn-sm"
                  disabled={data.page <= 1}
                  onClick={() => updateQuery({ page: data.page - 1 })}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="pc-btn pc-btn-sm"
                  disabled={data.page >= data.totalPages}
                  onClick={() => updateQuery({ page: data.page + 1 })}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </s-section>

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="pc-modal-backdrop" role="dialog" aria-modal="true">
          <div className="pc-modal" style={{ maxWidth: 460 }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--pc-border)" }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>Confirm Deletion</h3>
            </div>
            <div style={{ padding: "16px 20px", fontSize: 14 }}>
              {confirmDelete.mode === "bulk"
                ? `Are you sure you want to permanently delete ${selectedIds.length} selected option set(s)? This cannot be undone.`
                : `Are you sure you want to delete "${confirmDelete.name}"? Any assigned products will stop showing these options.`}
            </div>
            <div
              style={{
                padding: "12px 20px",
                borderTop: "1px solid var(--pc-border)",
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
              }}
            >
              <button type="button" className="pc-btn" onClick={() => setConfirmDelete(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="pc-btn pc-btn-danger"
                onClick={() => {
                  if (confirmDelete.mode === "bulk") {
                    submitAction({ intent: "bulk", ids: selectedIds, bulkAction: "delete" });
                  } else {
                    submitAction({ intent: "delete", id: confirmDelete.id });
                  }
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Preview Modal */}
      {previewOptionSet && (
        <div className="pc-modal-backdrop" role="dialog" aria-modal="true">
          <div className="pc-modal" style={{ maxWidth: 680 }}>
            <div
              style={{
                padding: "14px 18px",
                borderBottom: "1px solid var(--pc-border)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <h3 style={{ margin: 0, fontSize: 16 }}>Preview: {previewOptionSet.name}</h3>
              <button type="button" className="pc-btn pc-btn-sm" onClick={() => setPreviewOptionSet(null)}>
                Close
              </button>
            </div>
            <div style={{ padding: 20, overflowY: "auto" }}>
              <OptionSetPreviewRenderer optionSet={previewOptionSet} />
            </div>
          </div>
        </div>
      )}
    </s-page>
  );
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
