import { useEffect, useRef, useState } from "react";
import { useApolloClient } from "@apollo/client";
import { GET_TASKS_BY_NOTE_QUERY } from "../graphql/queries";
import TaskLinkerField from "./TaskLinkerField";
import {
  formatNoteTimestamp,
  getNoteColorMeta,
  NOTE_COLORS,
  PRESET_NOTE_LABELS,
} from "../utils/noteHelpers";

export default function NoteEditModal({
  note,
  loading,
  errorMessage,
  onClose,
  onSave,
}) {
  const client = useApolloClient();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [color, setColor] = useState("#ffffff");
  const [isPinned, setIsPinned] = useState(false);
  const [labels, setLabels] = useState([]);
  const [linkedItems, setLinkedItems] = useState([]);
  const [customLabel, setCustomLabel] = useState("");
  const [validationError, setValidationError] = useState("");
  const itemsTouchedRef = useRef(false);

  const isCreateMode = Boolean(note && !note.id);

  useEffect(() => {
    if (!note) {
      return undefined;
    }

    let cancelled = false;
    itemsTouchedRef.current = false;

    const initialEntities = Array.isArray(note.linkedEntities)
      ? note.linkedEntities
      : Array.isArray(note.linkedTasks)
      ? note.linkedTasks.map((task) => ({
          id: task.id,
          entityType: "TASK",
          title: task.title,
          status: task.status || null,
          date: null,
        }))
      : [];

    setTitle(note.title || "");
    setContent(note.content || "");
    setColor(note.color || "#ffffff");
    setIsPinned(Boolean(note.isPinned));
    setLabels(Array.isArray(note.labels) ? note.labels : []);
    setLinkedItems(initialEntities);
    setCustomLabel("");
    setValidationError("");

    if (note.id && !Array.isArray(note.linkedEntities)) {
      client
        .query({
          query: GET_TASKS_BY_NOTE_QUERY,
          variables: { noteId: note.id },
          fetchPolicy: "network-only",
        })
        .then(({ data }) => {
          if (!cancelled && !itemsTouchedRef.current && Array.isArray(data?.getTasksByNote)) {
            setLinkedItems(
              data.getTasksByNote.map((task) => ({
                id: task.id,
                entityType: "TASK",
                title: task.title,
                status: task.status || null,
                date: null,
              }))
            );
          }
        })
        .catch(() => {
          // Keep initial fallback if refresh fails silently
        });
    }

    return () => {
      cancelled = true;
    };
  }, [note, client]);

  useEffect(() => {
    if (!note) {
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !loading) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [note, loading, onClose]);

  if (!note) {
    return null;
  }

  const toggleLabel = (labelValue) => {
    setLabels((prev) => {
      const exists = prev.some(
        (item) => item.toLowerCase() === labelValue.toLowerCase()
      );
      if (exists) {
        return prev.filter(
          (item) => item.toLowerCase() !== labelValue.toLowerCase()
        );
      }
      return [...prev, labelValue];
    });
  };

  const handleAddCustomLabel = () => {
    const trimmed = customLabel.trim();
    if (!trimmed) {
      return;
    }
    setLabels((prev) => {
      const exists = prev.some(
        (item) => item.toLowerCase() === trimmed.toLowerCase()
      );
      return exists ? prev : [...prev, trimmed.slice(0, 40)];
    });
    setCustomLabel("");
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (loading) {
      return;
    }

    if (!title.trim() && !content.trim()) {
      setValidationError("Please enter a title or note content.");
      return;
    }

    setValidationError("");
    onSave({
      title: title.trim(),
      content,
      color,
      isPinned,
      labels,
      linkedItems: linkedItems.map((item) => ({
        entityType: item.entityType || "TASK",
        entityId: item.id,
      })),
    });
  };

  const colorMeta = getNoteColorMeta(color);
  const allLabelChoices = [
    ...PRESET_NOTE_LABELS,
    ...labels.filter(
      (lbl) =>
        !PRESET_NOTE_LABELS.some(
          (preset) => preset.toLowerCase() === lbl.toLowerCase()
        )
    ),
  ];

  return (
    <div
      className="db-modal-backdrop"
      role="presentation"
      onClick={() => {
        if (!loading) {
          onClose();
        }
      }}
    >
      <div
        className="db-modal notes-edit-modal"
        style={{
          backgroundColor: colorMeta.value,
          borderColor: colorMeta.border,
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-note-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="db-modal-header notes-modal-header">
          <div className="notes-edit-header-left">
            <h3 id="edit-note-modal-title">
              {isCreateMode ? "Create New Note" : "Edit Note"}
            </h3>
            {note.updatedAt && (
              <p>Last updated {formatNoteTimestamp(note.updatedAt)}</p>
            )}
          </div>

          <div className="notes-edit-header-actions">
            {!note.isArchived && (
              <button
                type="button"
                className={`notes-icon-circle ${
                  isPinned ? "notes-icon-circle--pinned" : ""
                }`}
                onClick={() => setIsPinned((prev) => !prev)}
                disabled={loading}
                title={isPinned ? "Unpin note" : "Pin note"}
                aria-label={isPinned ? "Unpin note" : "Pin note"}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill={isPinned ? "currentColor" : "none"}
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 17v5" />
                  <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
                </svg>
              </button>
            )}

            <button
              type="button"
              className="db-modal-close"
              onClick={onClose}
              disabled={loading}
              aria-label="Close modal"
            >
              ✕
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="db-modal-body notes-modal-body">
            {(validationError || errorMessage) && (
              <div className="alert-error" role="alert">
                {validationError || errorMessage}
              </div>
            )}

            <input
              type="text"
              className="notes-editor-title-input"
              placeholder="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={loading}
              maxLength={200}
            />

            <textarea
              className="notes-editor-content-input notes-editor-content-input--modal"
              placeholder="Take a note..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
              disabled={loading}
              rows={6}
              maxLength={10000}
            />

            <div className="notes-labels-tasks-grid">
              <div className="notes-editor-meta-block">
                <span className="notes-meta-label">Labels</span>
                <div className="notes-label-choices">
                  {allLabelChoices.map((lbl) => {
                    const selected = labels.some(
                      (item) => item.toLowerCase() === lbl.toLowerCase()
                    );
                    return (
                      <button
                        key={lbl}
                        type="button"
                        className={`notes-label-chip ${
                          selected ? "notes-label-chip--selected" : ""
                        }`}
                        onClick={() => toggleLabel(lbl)}
                        disabled={loading}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>

                <div className="notes-custom-label-row">
                  <input
                    type="text"
                    className="notes-custom-label-input"
                    placeholder="Add custom label..."
                    value={customLabel}
                    onChange={(e) => setCustomLabel(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddCustomLabel();
                      }
                    }}
                    disabled={loading}
                    maxLength={40}
                  />
                  <button
                    type="button"
                    className="db-btn db-btn-secondary db-btn-sm"
                    onClick={handleAddCustomLabel}
                    disabled={loading || !customLabel.trim()}
                  >
                    Add Label
                  </button>
                </div>
              </div>

              <div className="notes-editor-meta-block">
                <span className="notes-meta-label">Link Tasks &amp; Daily Work</span>
                <TaskLinkerField
                  selectedItems={linkedItems}
                  onChange={(nextItems) => {
                    itemsTouchedRef.current = true;
                    setLinkedItems(nextItems);
                  }}
                  disabled={loading}
                  idPrefix="edit-modal-work-linker"
                />
              </div>
            </div>

            <div className="notes-editor-meta-block">
              <span className="notes-meta-label">Color</span>
              <div className="notes-color-palette">
                {NOTE_COLORS.map((swatch) => (
                  <button
                    key={swatch.value}
                    type="button"
                    className={`notes-color-swatch ${
                      color === swatch.value
                        ? "notes-color-swatch--active"
                        : ""
                    }`}
                    style={{ backgroundColor: swatch.value }}
                    onClick={() => setColor(swatch.value)}
                    disabled={loading}
                    title={swatch.label}
                    aria-label={`Select ${swatch.label} color`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="db-modal-footer notes-modal-footer">
            <button
              type="button"
              className="db-btn db-btn-secondary"
              onClick={onClose}
              disabled={loading}
            >
              Close
            </button>
            <button
              type="submit"
              className="db-btn db-btn-primary"
              disabled={loading}
            >
              {loading ? (
                <>
                  <span className="spinner spinner--white" aria-hidden="true" />
                  <span>Saving...</span>
                </>
              ) : (
                isCreateMode ? "Save Note" : "Save Changes"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
