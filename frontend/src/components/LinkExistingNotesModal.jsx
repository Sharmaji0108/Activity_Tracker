import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@apollo/client";
import { Check, Search } from "lucide-react";
import { LINK_NOTE_TO_TASK_MUTATION } from "../graphql/mutations";
import { SEARCH_NOTES_QUERY } from "../graphql/queries";
import { formatNoteTimestamp, getNoteColorMeta } from "../utils/noteHelpers";

function truncatePreview(text, maxLength = 110) {
  if (!text || typeof text !== "string") {
    return "";
  }
  const normalized = text.trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }
  return `${normalized.slice(0, maxLength).trimEnd()}...`;
}

export default function LinkExistingNotesModal({
  isOpen,
  task,
  linkedNoteIds = [],
  onClose,
  onLinked,
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedNoteIds, setSelectedNoteIds] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    setSearchTerm("");
    setDebouncedSearch("");
    setSelectedNoteIds([]);
    setErrorMessage("");

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !submitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, submitting, onClose]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const { data, loading, error } = useQuery(SEARCH_NOTES_QUERY, {
    variables: debouncedSearch ? { search: debouncedSearch } : {},
    skip: !isOpen,
    fetchPolicy: "network-only",
  });

  const [linkNoteToTask] = useMutation(LINK_NOTE_TO_TASK_MUTATION);

  if (!isOpen || !task) {
    return null;
  }

  const alreadyLinkedSet = new Set(linkedNoteIds);
  const notes = data?.searchNotes || [];

  const toggleNoteSelection = (noteId) => {
    if (alreadyLinkedSet.has(noteId) || submitting) {
      return;
    }
    setSelectedNoteIds((prev) =>
      prev.includes(noteId) ? prev.filter((id) => id !== noteId) : [...prev, noteId]
    );
  };

  const handleConfirmLink = async () => {
    if (!selectedNoteIds.length || submitting) {
      return;
    }
    setSubmitting(true);
    setErrorMessage("");
    try {
      await Promise.all(
        selectedNoteIds.map((noteId) =>
          linkNoteToTask({
            variables: { noteId, taskId: task.id },
          })
        )
      );
      await onLinked(selectedNoteIds.length);
    } catch (err) {
      const msg =
        err?.graphQLErrors?.[0]?.message ||
        err?.message ||
        "Failed to link selected notes. Please try again.";
      setErrorMessage(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="db-modal-backdrop"
      role="presentation"
      onClick={() => {
        if (!submitting) {
          onClose();
        }
      }}
    >
      <div
        className="db-modal notes-link-existing-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="link-existing-notes-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="db-modal-header">
          <div>
            <h3 id="link-existing-notes-title">Link Existing Note</h3>
            <p className="db-modal-subtitle">
              Select from your personal notes to link to &ldquo;{task.title}&rdquo;.
            </p>
          </div>
          <button
            type="button"
            className="db-modal-close"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close dialog"
          >
            ✕
          </button>
        </div>

        <div className="db-modal-body">
          {errorMessage && (
            <div className="alert-error" role="alert">
              {errorMessage}
            </div>
          )}

          <div className="notes-link-search-bar">
            <Search size={15} className="notes-task-search-icon" aria-hidden="true" />
            <input
              type="text"
              className="notes-task-search-input"
              placeholder="Search your notes by title or content..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              disabled={submitting}
              autoFocus
            />
          </div>

          <div className="notes-link-existing-list">
            {loading ? (
              <div className="notes-task-dropdown-state">Loading your notes...</div>
            ) : error ? (
              <div className="notes-task-dropdown-state notes-task-dropdown-state--error">
                {error.graphQLErrors?.[0]?.message || "Failed to load your notes."}
              </div>
            ) : notes.length === 0 ? (
              <div className="notes-task-dropdown-state">
                {debouncedSearch
                  ? "No matching notes found."
                  : "You have no personal notes yet. Use Create New Note instead."}
              </div>
            ) : (
              notes.map((note) => {
                const isAlreadyLinked = alreadyLinkedSet.has(note.id);
                const isSelected = selectedNoteIds.includes(note.id);
                const colorMeta = getNoteColorMeta(note.color);
                const preview = truncatePreview(note.content);

                return (
                  <button
                    key={note.id}
                    type="button"
                    className={`notes-link-existing-item ${
                      isSelected ? "is-selected" : ""
                    } ${isAlreadyLinked ? "is-already-linked" : ""}`}
                    onClick={() => toggleNoteSelection(note.id)}
                    disabled={isAlreadyLinked || submitting}
                  >
                    <span
                      className={`notes-task-checkbox ${
                        isSelected || isAlreadyLinked ? "is-checked" : ""
                      }`}
                    >
                      {(isSelected || isAlreadyLinked) && <Check size={12} />}
                    </span>
                    <span
                      className="notes-link-color-dot"
                      style={{
                        backgroundColor: colorMeta.value,
                        borderColor: colorMeta.border,
                      }}
                    />
                    <div className="notes-link-existing-info">
                      <div className="notes-link-existing-top">
                        <span className="notes-link-existing-title">
                          {note.title?.trim() || "Untitled note"}
                        </span>
                        {isAlreadyLinked && (
                          <span className="notes-task-status notes-task-status--completed">
                            Already linked
                          </span>
                        )}
                      </div>
                      {preview && (
                        <p className="notes-link-existing-preview">{preview}</p>
                      )}
                      {note.createdAt && (
                        <span className="notes-link-existing-date">
                          Created {formatNoteTimestamp(note.createdAt)}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="db-modal-footer">
          <button
            type="button"
            className="db-btn db-btn-secondary"
            onClick={onClose}
            disabled={submitting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="db-btn db-btn-primary"
            onClick={handleConfirmLink}
            disabled={submitting || selectedNoteIds.length === 0}
          >
            {submitting
              ? "Linking..."
              : `Link Selected (${selectedNoteIds.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}
