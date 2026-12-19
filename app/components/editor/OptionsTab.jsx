import { useState } from "react";
import { createFieldInstance, getFieldTypeDefinition } from "../../constants/fieldTypes.js";
import {
  DragGripIcon,
  DuplicateIcon,
  EditIcon,
  PlusIcon,
  TrashIcon,
} from "../Icons.jsx";
import AddOptionModal from "./AddOptionModal.jsx";
import FieldConfigPanel from "./FieldConfigPanel.jsx";

export default function OptionsTab({ optionSet, onUpdate }) {
  const [showAddModal, setShowAddModal] = useState(false);
  const [expandedFieldId, setExpandedFieldId] = useState(null);
  const [newGroupName, setNewGroupName] = useState("");
  const [dragIndex, setDragIndex] = useState(null);

  const fields = optionSet.fields || [];
  const groups = optionSet.groups || [];

  const handleAddField = (type, groupId) => {
    const instance = createFieldInstance(type, {
      groupId: groupId || null,
      sortOrder: fields.length,
    });
    onUpdate({ fields: [...fields, instance] });
    setExpandedFieldId(instance.id);
  };

  const handleUpdateField = (idx, updated) => {
    const next = [...fields];
    next[idx] = updated;
    onUpdate({ fields: next });
  };

  const handleDuplicateField = (idx) => {
    const src = fields[idx];
    const copy = JSON.parse(JSON.stringify(src));
    const suffix = Math.random().toString(36).slice(2, 6);
    copy.id = `${src.type}_${suffix}`;
    copy.fieldKey = `${src.fieldKey || src.id}_${suffix}`;
    copy.label = `${src.label} (Copy)`;
    const next = [...fields];
    next.splice(idx + 1, 0, copy);
    onUpdate({ fields: next.map((f, i) => ({ ...f, sortOrder: i })) });
    setExpandedFieldId(copy.id);
  };

  const handleDeleteField = (idx) => {
    const next = fields.filter((_, i) => i !== idx).map((f, i) => ({ ...f, sortOrder: i }));
    onUpdate({ fields: next });
  };

  const moveField = (fromIdx, toIdx) => {
    if (toIdx < 0 || toIdx >= fields.length || fromIdx === toIdx) return;
    const next = [...fields];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onUpdate({ fields: next.map((f, i) => ({ ...f, sortOrder: i })) });
  };

  const handleAddGroup = () => {
    const name = newGroupName.trim() || `Option Group ${groups.length + 1}`;
    const grp = {
      id: `grp_${Date.now()}`,
      name,
      sortOrder: groups.length,
      collapsed: false,
      requiredGroup: false,
      conditions: { enabled: false, match: "all", rules: [] },
    };
    onUpdate({ groups: [...groups, grp] });
    setNewGroupName("");
  };

  const updateGroup = (idx, patch) => {
    const next = [...groups];
    next[idx] = { ...next[idx], ...patch };
    onUpdate({ groups: next });
  };

  const moveGroup = (fromIdx, toIdx) => {
    if (toIdx < 0 || toIdx >= groups.length) return;
    const next = [...groups];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onUpdate({ groups: next.map((g, i) => ({ ...g, sortOrder: i })) });
  };

  const deleteGroup = (grpId) => {
    onUpdate({
      groups: groups.filter((g) => g.id !== grpId),
      fields: fields.map((f) => (f.groupId === grpId ? { ...f, groupId: null } : f)),
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Option Set Identity */}
      <div className="pc-card pc-card-compact">
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 2fr) minmax(110px, 1fr)",
            gap: 12,
          }}
        >
          <div className="pc-field" style={{ marginBottom: 0 }}>
            <label className="pc-label" htmlFor="ed-os-name">Option Set Name *</label>
            <input
              id="ed-os-name"
              className="pc-input"
              value={optionSet.name || ""}
              onChange={(e) => onUpdate({ name: e.target.value })}
            />
          </div>
          <div className="pc-field" style={{ marginBottom: 0 }}>
            <label className="pc-label" htmlFor="ed-os-prio">Display Priority</label>
            <input
              id="ed-os-prio"
              type="number"
              className="pc-input"
              min={0}
              max={9999}
              title="Lower number displays first"
              value={optionSet.priority ?? 100}
              onChange={(e) => onUpdate({ priority: Number(e.target.value) || 0 })}
            />
          </div>
        </div>
      </div>

      {/* Add Option & Group Actions */}
      <div className="pc-card pc-card-compact">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <button
            type="button"
            className="pc-btn pc-btn-primary"
            onClick={() => setShowAddModal(true)}
          >
            <PlusIcon size={15} /> Add Option
          </button>
          <div style={{ display: "flex", gap: 6, flex: 1, minWidth: 210 }}>
            <input
              className="pc-input"
              placeholder="New option group name..."
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
            />
            <button type="button" className="pc-btn" onClick={handleAddGroup}>
              <PlusIcon size={14} /> Add Group
            </button>
          </div>
        </div>
      </div>

      {/* Option Groups List */}
      {groups.length > 0 && (
        <div className="pc-card pc-card-compact">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <strong style={{ fontSize: 13 }}>Option Groups ({groups.length})</strong>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {groups.map((grp, gIdx) => (
              <div
                key={grp.id}
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 8,
                  alignItems: "center",
                  padding: "8px 10px",
                  border: "1px solid var(--pc-border)",
                  borderRadius: 7,
                  background: "#fafbfc",
                }}
              >
                <input
                  className="pc-input"
                  style={{ flex: 1, minWidth: 140 }}
                  value={grp.name}
                  onChange={(e) => updateGroup(gIdx, { name: e.target.value })}
                />
                <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(grp.requiredGroup)}
                    onChange={(e) => updateGroup(gIdx, { requiredGroup: e.target.checked })}
                  />
                  Required group
                </label>
                <div style={{ display: "flex", gap: 4 }}>
                  <button type="button" className="pc-btn pc-btn-sm pc-btn-icon" onClick={() => moveGroup(gIdx, gIdx - 1)}>
                    ↑
                  </button>
                  <button type="button" className="pc-btn pc-btn-sm pc-btn-icon" onClick={() => moveGroup(gIdx, gIdx + 1)}>
                    ↓
                  </button>
                  <button
                    type="button"
                    className="pc-btn pc-btn-sm pc-btn-danger"
                    onClick={() => deleteGroup(grp.id)}
                  >
                    <TrashIcon size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Fields List or Empty State */}
      {fields.length === 0 ? (
        <div className="pc-card" style={{ textAlign: "center", padding: "40px 18px" }}>
          <h3 style={{ margin: "0 0 6px", fontSize: 16 }}>No customization options yet</h3>
          <p className="pc-help" style={{ marginBottom: 16 }}>
            Add your first option field to start building this product customizer.
          </p>
          <button
            type="button"
            className="pc-btn pc-btn-primary"
            onClick={() => setShowAddModal(true)}
          >
            <PlusIcon size={15} /> Add your first option
          </button>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {fields.map((field, idx) => {
            const def = getFieldTypeDefinition(field.type);
            const isExpanded = expandedFieldId === field.id;
            const grpName = groups.find((g) => g.id === field.groupId)?.name;

            return (
              <div
                key={field.id}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null) moveField(dragIndex, idx);
                  setDragIndex(null);
                }}
                className={`pc-field-card ${isExpanded ? "is-expanded" : ""}`}
              >
                <div className="pc-field-card-top">
                  <button
                    type="button"
                    className="pc-field-card-trigger"
                    onClick={() => setExpandedFieldId(isExpanded ? null : field.id)}
                  >
                    <span
                      title="Drag to reorder"
                      style={{
                        cursor: "grab",
                        color: "#8c9196",
                        paddingTop: 2,
                        flexShrink: 0,
                      }}
                    >
                      <DragGripIcon size={15} />
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: 13.5,
                          lineHeight: 1.35,
                          wordBreak: "break-word",
                          color: "var(--pc-text)",
                        }}
                      >
                        {field.label || "(Untitled Field)"}{" "}
                        {field.required && <span style={{ color: "var(--pc-critical)" }}>*</span>}
                      </div>
                      <div className="pc-field-card-meta">
                        <span className="pc-badge pc-badge-disabled">{def?.label || field.type}</span>
                        <span className={`pc-badge ${field.required ? "pc-badge-info" : "pc-badge-disabled"}`}>
                          {field.required ? "Required" : "Optional"}
                        </span>
                        {grpName && <span className="pc-badge pc-badge-active">{grpName}</span>}
                      </div>
                    </div>
                  </button>

                  <div className="pc-field-card-actions">
                    <button
                      type="button"
                      className="pc-btn pc-btn-sm pc-btn-icon"
                      onClick={() => moveField(idx, idx - 1)}
                      disabled={idx === 0}
                      title="Move up"
                      aria-label={`Move ${field.label || "field"} up`}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="pc-btn pc-btn-sm pc-btn-icon"
                      onClick={() => moveField(idx, idx + 1)}
                      disabled={idx === fields.length - 1}
                      title="Move down"
                      aria-label={`Move ${field.label || "field"} down`}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="pc-btn pc-btn-sm"
                      onClick={() => handleDuplicateField(idx)}
                    >
                      <DuplicateIcon size={13} /> Duplicate
                    </button>
                    <button
                      type="button"
                      className={`pc-btn pc-btn-sm ${isExpanded ? "pc-btn-primary" : ""}`}
                      onClick={() => setExpandedFieldId(isExpanded ? null : field.id)}
                    >
                      <EditIcon size={13} /> {isExpanded ? "Collapse" : "Edit"}
                    </button>
                    <button
                      type="button"
                      className="pc-btn pc-btn-sm pc-btn-danger"
                      onClick={() => handleDeleteField(idx)}
                    >
                      <TrashIcon size={13} /> Delete
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <FieldConfigPanel
                    field={field}
                    allFields={fields}
                    groups={groups}
                    onChange={(updated) => handleUpdateField(idx, updated)}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      <AddOptionModal
        open={showAddModal}
        groups={groups}
        onAdd={handleAddField}
        onClose={() => setShowAddModal(false)}
      />
    </div>
  );
}
