import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@apollo/client";
import ConfirmDeleteNoteModal from "../components/ConfirmDeleteNoteModal";
import NoteCard from "../components/NoteCard";
import NoteEditModal from "../components/NoteEditModal";
import TaskLinkerField from "../components/TaskLinkerField";
import {
  ARCHIVE_NOTE_MUTATION,
  CREATE_NOTE_MUTATION,
  DELETE_NOTE_MUTATION,
  RESTORE_NOTE_MUTATION,
  TOGGLE_PIN_NOTE_MUTATION,
  UPDATE_FLOATING_NOTE_STATE_MUTATION,
  UPDATE_NOTE_MUTATION,
} from "../graphql/mutations";
import {
  ARCHIVED_NOTES_QUERY,
  FLOATING_NOTES_QUERY,
  NOTES_QUERY,
} from "../graphql/queries";
import {
  findCollisionAwareInitialPosition,
  getEstimatedFloatingDimensions,
} from "../utils/floatingNotePosition";
import {
  getNoteColorMeta,
  NOTE_COLORS,
  PRESET_NOTE_LABELS,
} from "../utils/noteHelpers";

function getFriendlyNoteError(error, fallback) {
  if (!error) {
    return "";
  }
  const gqlError = error.graphQLErrors?.[0];
  if (gqlError?.message) {
    return gqlError.message;
  }
  if (error.networkError) {
    return "Unable to reach the server. Please check your connection and try again.";
  }
  return fallback;
}

export default function Notes() {
  const contentInputRef = useRef(null);

  const [activeTab, setActiveTab] = useState("NOTES"); // "NOTES" | "ARCHIVED"
  const [viewMode, setViewMode] = useState("grid"); // "grid" | "list"
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedLabel, setSelectedLabel] = useState("");

  // Create note composer state ("Take a note...")
  const [isComposerExpanded, setIsComposerExpanded] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");
  const [newColor, setNewColor] = useState("#ffffff");
  const [newIsPinned, setNewIsPinned] = useState(false);
  const [newLabels, setNewLabels] = useState([]);
  const [newLinkedTasks, setNewLinkedTasks] = useState([]);
  const [customNewLabel, setCustomNewLabel] = useState("");
  const [composerError, setComposerError] = useState("");

  // Edit & Delete modals state
  const [editingNote, setEditingNote] = useState(null);
  const [editModalError, setEditModalError] = useState("");
  const [noteToDelete, setNoteToDelete] = useState(null);
  const [deleteModalError, setDeleteModalError] = useState("");
  const [busyNoteId, setBusyNoteId] = useState(null);
  const [feedback, setFeedback] = useState({ type: "", message: "" });

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
    }, 200);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const queryVariables = useMemo(() => {
    const vars = {};
    if (debouncedSearch) {
      vars.search = debouncedSearch;
    }
    if (selectedLabel) {
      vars.label = selectedLabel;
    }
    return vars;
  }, [debouncedSearch, selectedLabel]);

  const {
    data: notesData,
    loading: notesLoading,
    error: notesError,
    refetch: refetchNotes,
  } = useQuery(NOTES_QUERY, {
    variables: queryVariables,
    skip: activeTab !== "NOTES",
    fetchPolicy: "cache-and-network",
  });

  const {
    data: archivedData,
    loading: archivedLoading,
    error: archivedError,
    refetch: refetchArchivedNotes,
  } = useQuery(ARCHIVED_NOTES_QUERY, {
    variables: queryVariables,
    skip: activeTab !== "ARCHIVED",
    fetchPolicy: "cache-and-network",
  });

  const { data: floatingData } = useQuery(FLOATING_NOTES_QUERY, {
    fetchPolicy: "cache-and-network",
  });

  const refetchOptions = {
    refetchQueries: ["Notes", "ArchivedNotes", "FloatingNotes"],
    awaitRefetchQueries: true,
  };

  const [createNote, { loading: creatingNote }] = useMutation(
    CREATE_NOTE_MUTATION,
    refetchOptions
  );
  const [updateNote, { loading: updatingNote }] = useMutation(
    UPDATE_NOTE_MUTATION,
    refetchOptions
  );
  const [deleteNote, { loading: deletingNote }] = useMutation(
    DELETE_NOTE_MUTATION,
    refetchOptions
  );
  const [togglePinNote] = useMutation(
    TOGGLE_PIN_NOTE_MUTATION,
    refetchOptions
  );
  const [archiveNote] = useMutation(ARCHIVE_NOTE_MUTATION, refetchOptions);
  const [restoreNote] = useMutation(RESTORE_NOTE_MUTATION, refetchOptions);
  const [updateFloatingNoteState] = useMutation(
    UPDATE_FLOATING_NOTE_STATE_MUTATION,
    refetchOptions
  );

  const rawNotes = useMemo(() => {
    return activeTab === "NOTES"
      ? notesData?.notes || []
      : archivedData?.archivedNotes || [];
  }, [activeTab, notesData, archivedData]);

  // Apply immediate client-side match on top of backend search/label results for zero-lag typing
  const visibleNotes = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return rawNotes.filter((note) => {
      const labelMatches =
        !selectedLabel ||
        (Array.isArray(note.labels) &&
          note.labels.some(
            (lbl) => lbl.toLowerCase() === selectedLabel.toLowerCase()
          ));
      if (!labelMatches) {
        return false;
      }
      if (!query) {
        return true;
      }
      const inTitle = (note.title || "").toLowerCase().includes(query);
      const inContent = (note.content || "").toLowerCase().includes(query);
      return inTitle || inContent;
    });
  }, [rawNotes, searchTerm, selectedLabel]);

  const pinnedNotes = useMemo(
    () => visibleNotes.filter((note) => note.isPinned),
    [visibleNotes]
  );

  const unpinnedNotes = useMemo(
    () => visibleNotes.filter((note) => !note.isPinned),
    [visibleNotes]
  );

  const availableLabels = useMemo(() => {
    const combined = [...PRESET_NOTE_LABELS];
    for (const note of rawNotes) {
      for (const lbl of note.labels || []) {
        if (!combined.some((item) => item.toLowerCase() === lbl.toLowerCase())) {
          combined.push(lbl);
        }
      }
    }
    return combined;
  }, [rawNotes]);

  const resetComposer = () => {
    setIsComposerExpanded(false);
    setNewTitle("");
    setNewContent("");
    setNewColor("#ffffff");
    setNewIsPinned(false);
    setNewLabels([]);
    setNewLinkedTasks([]);
    setCustomNewLabel("");
    setComposerError("");
  };

  const openAndFocusComposer = () => {
    if (activeTab !== "NOTES") {
      setActiveTab("NOTES");
    }
    setIsComposerExpanded(true);
    setComposerError("");
    setTimeout(() => {
      contentInputRef.current?.focus();
    }, 30);
  };

  const toggleComposerLabel = (labelValue) => {
    setNewLabels((prev) => {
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

  const handleAddCustomComposerLabel = () => {
    const trimmed = customNewLabel.trim();
    if (!trimmed) {
      return;
    }
    setNewLabels((prev) => {
      const exists = prev.some(
        (item) => item.toLowerCase() === trimmed.toLowerCase()
      );
      return exists ? prev : [...prev, trimmed.slice(0, 40)];
    });
    setCustomNewLabel("");
  };

  const handleCreateNote = async (e) => {
    e.preventDefault();
    if (creatingNote) {
      return;
    }

    if (!newTitle.trim() && !newContent.trim()) {
      setComposerError("Please enter a title or note content.");
      return;
    }

    setComposerError("");
    setFeedback({ type: "", message: "" });

    try {
      await createNote({
        variables: {
          input: {
            title: newTitle.trim(),
            content: newContent,
            color: newColor,
            isPinned: newIsPinned,
            labels: newLabels,
            linkedItems: newLinkedTasks.map((item) => ({
              entityType: item.entityType || "TASK",
              entityId: item.id,
            })),
          },
        },
      });
      resetComposer();
      setFeedback({
        type: "success",
        message: "Note saved.",
      });
    } catch (err) {
      setComposerError(
        getFriendlyNoteError(err, "Failed to save note. Please try again.")
      );
    }
  };

  const handleSaveEdit = async (input) => {
    if (!editingNote || updatingNote) {
      return;
    }

    setEditModalError("");
    setFeedback({ type: "", message: "" });
    setBusyNoteId(editingNote.id);

    try {
      const { data: result } = await updateNote({
        variables: {
          noteId: editingNote.id,
          input,
        },
      });
      if (result?.updateNote) {
        setEditingNote(null);
        setFeedback({
          type: "success",
          message: "Note updated.",
        });
      }
    } catch (err) {
      setEditModalError(
        getFriendlyNoteError(err, "Failed to update note. Please try again.")
      );
    } finally {
      setBusyNoteId(null);
    }
  };

  const handleTogglePin = async (note) => {
    if (busyNoteId === note.id) {
      return;
    }
    setBusyNoteId(note.id);
    setFeedback({ type: "", message: "" });
    try {
      await togglePinNote({ variables: { noteId: note.id } });
    } catch (err) {
      setFeedback({
        type: "error",
        message: getFriendlyNoteError(
          err,
          "Failed to update pin status. Please try again."
        ),
      });
    } finally {
      setBusyNoteId(null);
    }
  };

  const handleQuickColorChange = async (note, colorValue) => {
    if (busyNoteId === note.id) {
      return;
    }
    setBusyNoteId(note.id);
    setFeedback({ type: "", message: "" });
    try {
      await updateNote({
        variables: {
          noteId: note.id,
          input: { color: colorValue },
        },
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: getFriendlyNoteError(
          err,
          "Failed to update note color. Please try again."
        ),
      });
    } finally {
      setBusyNoteId(null);
    }
  };

  const handleArchiveNote = async (note) => {
    if (busyNoteId === note.id) {
      return;
    }
    setBusyNoteId(note.id);
    setFeedback({ type: "", message: "" });
    try {
      await archiveNote({ variables: { noteId: note.id } });
      setFeedback({
        type: "success",
        message: "Note archived.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: getFriendlyNoteError(
          err,
          "Failed to archive note. Please try again."
        ),
      });
    } finally {
      setBusyNoteId(null);
    }
  };

  const handleRestoreNote = async (note) => {
    if (busyNoteId === note.id) {
      return;
    }
    setBusyNoteId(note.id);
    setFeedback({ type: "", message: "" });
    try {
      await restoreNote({ variables: { noteId: note.id } });
      setFeedback({
        type: "success",
        message: "Note restored to Notes.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: getFriendlyNoteError(
          err,
          "Failed to restore note. Please try again."
        ),
      });
    } finally {
      setBusyNoteId(null);
    }
  };

  const handleToggleFloating = async (note) => {
    if (busyNoteId === note.id || note.isArchived) {
      return;
    }
    setBusyNoteId(note.id);
    setFeedback({ type: "", message: "" });
    try {
      const nextFloating = !note.isFloating;
      if (!nextFloating) {
        await updateFloatingNoteState({
          variables: {
            noteId: note.id,
            input: { isFloating: false },
          },
        });
        setFeedback({
          type: "success",
          message: "Floating sticky note closed. Note remains in Notes.",
        });
        return;
      }

      const activeFloating = Array.isArray(floatingData?.floatingNotes)
        ? floatingData.floatingNotes.filter((n) => n.id !== note.id)
        : [];
      const maxZ = activeFloating.reduce(
        (max, item) => Math.max(max, item.floatingZIndex || 1),
        1
      );
      const dims = getEstimatedFloatingDimensions(false);
      const hasSavedPos =
        typeof note.floatingX === "number" &&
        Number.isFinite(note.floatingX) &&
        typeof note.floatingY === "number" &&
        Number.isFinite(note.floatingY);
      const initialPos = hasSavedPos
        ? { x: note.floatingX, y: note.floatingY }
        : findCollisionAwareInitialPosition({
            existingNotes: activeFloating,
            width: dims.width,
            height: dims.height,
          });

      await updateFloatingNoteState({
        variables: {
          noteId: note.id,
          input: {
            isFloating: true,
            isMinimized: false,
            floatingX: initialPos.x,
            floatingY: initialPos.y,
            floatingZIndex: maxZ + 1,
          },
        },
      });
      setFeedback({
        type: "success",
        message:
          "Sticky note activated! Drag its header anywhere across the site.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: getFriendlyNoteError(
          err,
          "Failed to update floating sticky note state."
        ),
      });
    } finally {
      setBusyNoteId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!noteToDelete || deletingNote) {
      return;
    }
    setDeleteModalError("");
    setBusyNoteId(noteToDelete.id);
    setFeedback({ type: "", message: "" });

    try {
      const { data: result } = await deleteNote({
        variables: { noteId: noteToDelete.id },
      });
      if (result?.deleteNote) {
        setNoteToDelete(null);
        setFeedback({
          type: "success",
          message: "Note deleted permanently.",
        });
      }
    } catch (err) {
      setDeleteModalError(
        getFriendlyNoteError(
          err,
          "Failed to delete note. Please try again."
        )
      );
    } finally {
      setBusyNoteId(null);
    }
  };

  const isLoading = activeTab === "NOTES" ? notesLoading : archivedLoading;
  const activeError = activeTab === "NOTES" ? notesError : archivedError;
  const hasAnyData =
    activeTab === "NOTES" ? Boolean(notesData) : Boolean(archivedData);
  const composerColorMeta = getNoteColorMeta(newColor);

  const composerLabelChoices = [
    ...PRESET_NOTE_LABELS,
    ...newLabels.filter(
      (lbl) =>
        !PRESET_NOTE_LABELS.some(
          (preset) => preset.toLowerCase() === lbl.toLowerCase()
        )
    ),
  ];

  const renderNotesCollection = (list) => (
    <div className={viewMode === "list" ? "notes-list" : "notes-grid"}>
      {list.map((note) => (
        <NoteCard
          key={note.id}
          note={note}
          isBusy={busyNoteId === note.id}
          viewMode={viewMode}
          onOpenEdit={(target) => {
            setEditModalError("");
            setEditingNote(target);
          }}
          onTogglePin={handleTogglePin}
          onToggleFloat={handleToggleFloating}
          onChangeColor={handleQuickColorChange}
          onArchive={handleArchiveNote}
          onRestore={handleRestoreNote}
          onRequestDelete={(target) => {
            setDeleteModalError("");
            setNoteToDelete(target);
          }}
        />
      ))}
    </div>
  );

  return (
    <>
      <section className="db-page-header">
        <div>
          <h2 className="db-page-title">Notes</h2>
          <p className="db-page-subtitle">
            Personal sticky notes — private to your account across devices.
          </p>
        </div>

        <div className="db-page-actions">
          <div
            className="notes-view-toggle"
            role="group"
            aria-label="Notes layout view"
          >
            <button
              type="button"
              className={`notes-view-btn ${
                viewMode === "grid" ? "notes-view-btn--active" : ""
              }`}
              onClick={() => setViewMode("grid")}
              title="Grid view"
              aria-label="Grid view"
              aria-pressed={viewMode === "grid"}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="14" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
              </svg>
            </button>
            <button
              type="button"
              className={`notes-view-btn ${
                viewMode === "list" ? "notes-view-btn--active" : ""
              }`}
              onClick={() => setViewMode("list")}
              title="List view"
              aria-label="List view"
              aria-pressed={viewMode === "list"}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="8" y1="6" x2="21" y2="6" />
                <line x1="8" y1="12" x2="21" y2="12" />
                <line x1="8" y1="18" x2="21" y2="18" />
                <circle cx="4" cy="6" r="1" fill="currentColor" />
                <circle cx="4" cy="12" r="1" fill="currentColor" />
                <circle cx="4" cy="18" r="1" fill="currentColor" />
              </svg>
            </button>
          </div>

          <button
            type="button"
            className="db-btn db-btn-primary"
            onClick={openAndFocusComposer}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span>Create Note</span>
          </button>
        </div>
      </section>

      {feedback.message && (
        <div
          className={
            feedback.type === "error"
              ? "db-alert-error db-alert-banner"
              : "db-alert-success"
          }
          role={feedback.type === "error" ? "alert" : "status"}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            className="db-alert-dismiss"
            onClick={() => setFeedback({ type: "", message: "" })}
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      )}

      {/* Google Keep inspired expandable "Take a note..." composer */}
      {activeTab === "NOTES" && (
        <section className="notes-composer-wrap" aria-label="Create a note">
          {!isComposerExpanded ? (
            <button
              type="button"
              className="notes-composer-collapsed"
              onClick={openAndFocusComposer}
            >
              <span>Take a note...</span>
              <span className="notes-composer-hint">Click to expand</span>
            </button>
          ) : (
            <form
              className="notes-composer-expanded"
              style={{
                backgroundColor: composerColorMeta.value,
                borderColor: composerColorMeta.border,
              }}
              onSubmit={handleCreateNote}
              noValidate
            >
              <div className="notes-composer-top-row">
                <input
                  type="text"
                  className="notes-editor-title-input"
                  placeholder="Title (optional)"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  disabled={creatingNote}
                  maxLength={200}
                />
                <button
                  type="button"
                  className={`notes-icon-circle ${
                    newIsPinned ? "notes-icon-circle--pinned" : ""
                  }`}
                  onClick={() => setNewIsPinned((prev) => !prev)}
                  disabled={creatingNote}
                  title={newIsPinned ? "Unpin note" : "Pin note"}
                  aria-label={newIsPinned ? "Unpin note" : "Pin note"}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill={newIsPinned ? "currentColor" : "none"}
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
              </div>

              <textarea
                ref={contentInputRef}
                className="notes-editor-content-input"
                placeholder="Take a note..."
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                disabled={creatingNote}
                rows={4}
                maxLength={10000}
              />

              {composerError && (
                <div className="alert-error notes-inline-alert" role="alert">
                  {composerError}
                </div>
              )}

              <div className="notes-labels-tasks-grid">
                <div className="notes-composer-labels">
                  <span className="notes-meta-label">Labels</span>
                  <div className="notes-label-choices">
                    {composerLabelChoices.map((lbl) => {
                      const selected = newLabels.some(
                        (item) => item.toLowerCase() === lbl.toLowerCase()
                      );
                      return (
                        <button
                          key={lbl}
                          type="button"
                          className={`notes-label-chip ${
                            selected ? "notes-label-chip--selected" : ""
                          }`}
                          onClick={() => toggleComposerLabel(lbl)}
                          disabled={creatingNote}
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
                      placeholder="Custom label..."
                      value={customNewLabel}
                      onChange={(e) => setCustomNewLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddCustomComposerLabel();
                        }
                      }}
                      disabled={creatingNote}
                      maxLength={40}
                    />
                    <button
                      type="button"
                      className="db-btn db-btn-secondary db-btn-sm"
                      onClick={handleAddCustomComposerLabel}
                      disabled={creatingNote || !customNewLabel.trim()}
                    >
                      Add
                    </button>
                  </div>
                </div>

                <div className="notes-composer-link-tasks">
                  <span className="notes-meta-label">Link Tasks &amp; Daily Work</span>
                  <TaskLinkerField
                    selectedItems={newLinkedTasks}
                    onChange={setNewLinkedTasks}
                    disabled={creatingNote}
                    idPrefix="composer-work-linker"
                  />
                </div>
              </div>

              <div className="notes-composer-footer">
                <div className="notes-color-palette" role="group" aria-label="Note color">
                  {NOTE_COLORS.map((swatch) => (
                    <button
                      key={swatch.value}
                      type="button"
                      className={`notes-color-swatch ${
                        newColor === swatch.value
                          ? "notes-color-swatch--active"
                          : ""
                      }`}
                      style={{ backgroundColor: swatch.value }}
                      onClick={() => setNewColor(swatch.value)}
                      disabled={creatingNote}
                      title={swatch.label}
                      aria-label={`Select ${swatch.label} color`}
                    />
                  ))}
                </div>

                <div className="notes-composer-buttons">
                  <button
                    type="button"
                    className="db-btn db-btn-secondary db-btn-sm"
                    onClick={resetComposer}
                    disabled={creatingNote}
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    className="db-btn db-btn-primary db-btn-sm"
                    disabled={creatingNote}
                  >
                    {creatingNote ? "Saving..." : "Save"}
                  </button>
                </div>
              </div>
            </form>
          )}
        </section>
      )}

      <section className="db-section-card">
        <div className="notes-controls-top">
          <div className="db-filter-tabs" role="tablist" aria-label="Notes sections">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "NOTES"}
              className={`db-filter-tab ${
                activeTab === "NOTES" ? "db-filter-tab--active" : ""
              }`}
              onClick={() => setActiveTab("NOTES")}
            >
              Notes
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "ARCHIVED"}
              className={`db-filter-tab ${
                activeTab === "ARCHIVED" ? "db-filter-tab--active" : ""
              }`}
              onClick={() => {
                setIsComposerExpanded(false);
                setActiveTab("ARCHIVED");
              }}
            >
              Archived
            </button>
          </div>

          <div className="notes-search-and-count">
            <div className="db-search-box notes-search-box">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="db-search-icon"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="search"
                className="db-search-input"
                placeholder="Search notes by title or content..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                aria-label="Search notes"
              />
            </div>

            <span className="db-section-badge">
              {visibleNotes.length} {visibleNotes.length === 1 ? "note" : "notes"}
            </span>
          </div>
        </div>

        <div className="notes-label-filter-bar" aria-label="Filter by label">
          <button
            type="button"
            className={`notes-label-chip ${
              selectedLabel === "" ? "notes-label-chip--selected" : ""
            }`}
            onClick={() => setSelectedLabel("")}
          >
            All Labels
          </button>
          {availableLabels.map((lbl) => (
            <button
              key={lbl}
              type="button"
              className={`notes-label-chip ${
                selectedLabel.toLowerCase() === lbl.toLowerCase()
                  ? "notes-label-chip--selected"
                  : ""
              }`}
              onClick={() =>
                setSelectedLabel((prev) =>
                  prev.toLowerCase() === lbl.toLowerCase() ? "" : lbl
                )
              }
            >
              {lbl}
            </button>
          ))}
        </div>

        {isLoading && !hasAnyData ? (
          <div className="db-state-box">
            <div className="spinner" aria-hidden="true" />
            <span>Loading notes...</span>
          </div>
        ) : activeError && !hasAnyData ? (
          <div className="db-alert-error" role="alert">
            <div>
              <strong>Unable to load notes</strong>
              <p>
                {getFriendlyNoteError(
                  activeError,
                  "Failed to load your notes. Please try again."
                )}
              </p>
            </div>
            <button
              type="button"
              className="db-btn db-btn-secondary"
              onClick={() =>
                activeTab === "NOTES" ? refetchNotes() : refetchArchivedNotes()
              }
            >
              Try Again
            </button>
          </div>
        ) : visibleNotes.length === 0 ? (
          <div className="db-empty-state">
            <h4>
              {activeTab === "ARCHIVED"
                ? "No archived notes"
                : searchTerm.trim() || selectedLabel
                ? "No matching notes"
                : "No notes yet"}
            </h4>
            <p>
              {searchTerm.trim() || selectedLabel
                ? "Try clearing your search or selecting a different label."
                : activeTab === "ARCHIVED"
                ? "Notes you archive will appear here until you restore or delete them."
                : 'Click "Take a note..." above to create your first personal note.'}
            </p>
          </div>
        ) : activeTab === "NOTES" && pinnedNotes.length > 0 ? (
          <div className="notes-sections">
            <div>
              <h3 className="note-section-heading">PINNED</h3>
              {renderNotesCollection(pinnedNotes)}
            </div>

            {unpinnedNotes.length > 0 && (
              <div>
                <h3 className="note-section-heading">OTHERS</h3>
                {renderNotesCollection(unpinnedNotes)}
              </div>
            )}
          </div>
        ) : (
          renderNotesCollection(visibleNotes)
        )}
      </section>

      <NoteEditModal
        note={editingNote}
        loading={updatingNote}
        errorMessage={editModalError}
        onClose={() => {
          if (!updatingNote) {
            setEditingNote(null);
            setEditModalError("");
          }
        }}
        onSave={handleSaveEdit}
      />

      <ConfirmDeleteNoteModal
        note={noteToDelete}
        loading={deletingNote}
        errorMessage={deleteModalError}
        onClose={() => {
          if (!deletingNote) {
            setNoteToDelete(null);
            setDeleteModalError("");
          }
        }}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}
