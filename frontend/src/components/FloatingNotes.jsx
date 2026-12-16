import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@apollo/client";
import { ChevronDown, ChevronUp, GripHorizontal, X } from "lucide-react";
import NoteEditModal from "./NoteEditModal";
import {
  TOGGLE_PIN_NOTE_MUTATION,
  UPDATE_FLOATING_NOTE_STATE_MUTATION,
  UPDATE_NOTE_MUTATION,
} from "../graphql/mutations";
import { FLOATING_NOTES_QUERY } from "../graphql/queries";
import {
  clampNoteCoordinates,
  computeContentClearance,
  getEstimatedFloatingDimensions,
  getFloatingWorkspaceBounds,
} from "../utils/floatingNotePosition";
import { getNoteColorMeta, NOTE_COLORS } from "../utils/noteHelpers";

const INTERACTIVE_DRAG_GUARD_SELECTOR =
  'button, input, textarea, select, a, [data-no-drag="true"]';

export default function FloatingNotes({
  sidebarCollapsed,
  onClearanceChange,
}) {
  const { data } = useQuery(FLOATING_NOTES_QUERY, {
    fetchPolicy: "cache-and-network",
  });

  const [updateFloatingNoteState] = useMutation(
    UPDATE_FLOATING_NOTE_STATE_MUTATION,
    {
      refetchQueries: ["FloatingNotes", "Notes"],
    }
  );

  const [updateNote, { loading: updatingNote }] = useMutation(
    UPDATE_NOTE_MUTATION,
    {
      refetchQueries: ["FloatingNotes", "Notes", "ArchivedNotes"],
    }
  );

  const [togglePinNote] = useMutation(TOGGLE_PIN_NOTE_MUTATION, {
    refetchQueries: ["FloatingNotes", "Notes"],
  });

  const [localOverrides, setLocalOverrides] = useState({});
  const [dragState, setDragState] = useState(null);
  const [viewportTick, setViewportTick] = useState(0);
  const [openColorNoteId, setOpenColorNoteId] = useState(null);
  const [editingNote, setEditingNote] = useState(null);
  const [editModalError, setEditModalError] = useState("");
  const [busyNoteId, setBusyNoteId] = useState(null);

  const noteElementRefs = useRef(new Map());
  const saveTimersRef = useRef(new Map());
  const dragStateRef = useRef(null);

  useEffect(() => {
    dragStateRef.current = dragState;
  }, [dragState]);

  const rawFloatingNotes = useMemo(
    () => (Array.isArray(data?.floatingNotes) ? data.floatingNotes : []),
    [data]
  );

  // Merge authoritative server state with smooth optimistic overrides
  const resolvedNotes = useMemo(() => {
    const bounds = getFloatingWorkspaceBounds();
    const sorted = [...rawFloatingNotes].sort(
      (a, b) => (a.floatingZIndex || 1) - (b.floatingZIndex || 1)
    );

    return sorted
      .filter((note) => {
        const override = localOverrides[note.id];
        if (override && override.isFloating === false) {
          return false;
        }
        return Boolean(note.isFloating) && !note.isArchived;
      })
      .map((note, idx) => {
        const override = localOverrides[note.id] || {};
        const isMinimized =
          override.isMinimized !== undefined
            ? override.isMinimized
            : Boolean(note.isMinimized);
        const dims = getEstimatedFloatingDimensions(isMinimized);

        const defaultX = Math.max(
          bounds.minX,
          bounds.maxX - dims.width - idx * 24
        );
        const defaultY = bounds.minY + idx * 24;

        const targetX =
          dragState?.noteId === note.id
            ? dragState.currentX
            : override.floatingX ?? note.floatingX ?? defaultX;
        const targetY =
          dragState?.noteId === note.id
            ? dragState.currentY
            : override.floatingY ?? note.floatingY ?? defaultY;

        const clamped = clampNoteCoordinates({
          x: targetX,
          y: targetY,
          width: dims.width,
          height: dims.height,
          bounds,
        });

        const zIndex =
          override.floatingZIndex !== undefined
            ? override.floatingZIndex
            : note.floatingZIndex || idx + 1;

        return {
          ...note,
          isMinimized,
          resolvedX: clamped.x,
          resolvedY: clamped.y,
          resolvedZIndex: zIndex,
          resolvedWidth: dims.width,
          resolvedHeight: dims.height,
        };
      });
  }, [rawFloatingNotes, localOverrides, dragState, viewportTick, sidebarCollapsed]);

  const maxZIndex = useMemo(() => {
    return resolvedNotes.reduce(
      (max, note) => Math.max(max, note.resolvedZIndex || 1),
      1
    );
  }, [resolvedNotes]);

  // Clear local coordinate overrides once matching server state settles
  useEffect(() => {
    setLocalOverrides((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const note of rawFloatingNotes) {
        const ov = next[note.id];
        if (!ov || dragState?.noteId === note.id) {
          continue;
        }
        const timerActive = saveTimersRef.current.has(note.id);
        if (!timerActive) {
          const sameX =
            ov.floatingX === undefined || ov.floatingX === note.floatingX;
          const sameY =
            ov.floatingY === undefined || ov.floatingY === note.floatingY;
          const sameZ =
            ov.floatingZIndex === undefined ||
            ov.floatingZIndex === note.floatingZIndex;
          const sameMin =
            ov.isMinimized === undefined ||
            ov.isMinimized === Boolean(note.isMinimized);
          if (sameX && sameY && sameZ && sameMin) {
            delete next[note.id];
            changed = true;
          }
        }
      }
      return changed ? next : prev;
    });
  }, [rawFloatingNotes, dragState]);

  // Notify DashboardLayout of active floating rects for collision-aware page clearance
  useEffect(() => {
    if (!onClearanceChange) {
      return;
    }
    const itemsWithRects = resolvedNotes.map((n) => {
      const el = noteElementRefs.current.get(n.id);
      const r = el ? el.getBoundingClientRect() : null;
      return {
        x: n.resolvedX,
        y: n.resolvedY,
        width: r && r.width > 0 ? Math.round(r.width) : n.resolvedWidth,
        height: r && r.height > 0 ? Math.round(r.height) : n.resolvedHeight,
        isMinimized: n.isMinimized,
      };
    });
    onClearanceChange(computeContentClearance(itemsWithRects));
  }, [resolvedNotes, onClearanceChange]);

  // Reposition safely when window resizes or sidebar state changes
  useEffect(() => {
    const handleResize = () => {
      setViewportTick((t) => t + 1);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Cleanup any pending debounce save timers on unmount
  useEffect(() => {
    const timersMap = saveTimersRef.current;
    return () => {
      for (const timer of timersMap.values()) {
        clearTimeout(timer);
      }
      timersMap.clear();
    };
  }, []);

  const persistFloatingPatch = useCallback(
    (noteId, patch, delayMs = 180) => {
      const timers = saveTimersRef.current;
      if (timers.has(noteId)) {
        clearTimeout(timers.get(noteId));
        timers.delete(noteId);
      }

      if (delayMs <= 0) {
        updateFloatingNoteState({
          variables: { noteId, input: patch },
        }).catch(() => {});
        return;
      }

      const timer = setTimeout(() => {
        timers.delete(noteId);
        updateFloatingNoteState({
          variables: { noteId, input: patch },
        }).catch(() => {});
      }, delayMs);

      timers.set(noteId, timer);
    },
    [updateFloatingNoteState]
  );

  const bringNoteToFront = useCallback(
    (note, shouldPersist = true) => {
      const currentTop = resolvedNotes.reduce(
        (max, item) => Math.max(max, item.resolvedZIndex || 1),
        1
      );
      if ((note.resolvedZIndex || 1) >= currentTop && resolvedNotes.length <= 1) {
        return note.resolvedZIndex || 1;
      }
      const nextZ =
        (note.resolvedZIndex || 1) === currentTop ? currentTop : currentTop + 1;

      if (nextZ !== note.resolvedZIndex) {
        setLocalOverrides((prev) => ({
          ...prev,
          [note.id]: {
            ...(prev[note.id] || {}),
            floatingZIndex: nextZ,
          },
        }));
        if (shouldPersist) {
          persistFloatingPatch(note.id, { floatingZIndex: nextZ }, 150);
        }
      }
      return nextZ;
    },
    [resolvedNotes, persistFloatingPatch]
  );

  useEffect(() => {
    if (!dragState) {
      return undefined;
    }

    const handlePointerMove = (event) => {
      const current = dragStateRef.current;
      if (!current) {
        return;
      }
      const bounds = getFloatingWorkspaceBounds();
      const rawX = current.originX + (event.clientX - current.startClientX);
      const rawY = current.originY + (event.clientY - current.startClientY);
      const clamped = clampNoteCoordinates({
        x: rawX,
        y: rawY,
        width: current.noteWidth,
        height: current.noteHeight,
        bounds,
      });

      setDragState((prev) =>
        prev
          ? {
              ...prev,
              currentX: clamped.x,
              currentY: clamped.y,
              moved:
                prev.moved ||
                Math.abs(event.clientX - prev.startClientX) > 3 ||
                Math.abs(event.clientY - prev.startClientY) > 3,
            }
          : null
      );
    };

    const handlePointerUp = () => {
      const current = dragStateRef.current;
      setDragState(null);
      if (!current) {
        return;
      }

      const finalPatch = {
        floatingX: current.currentX,
        floatingY: current.currentY,
        floatingZIndex: current.targetZIndex,
      };

      setLocalOverrides((prev) => ({
        ...prev,
        [current.noteId]: {
          ...(prev[current.noteId] || {}),
          ...finalPatch,
        },
      }));

      persistFloatingPatch(current.noteId, finalPatch, 160);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [dragState?.noteId, persistFloatingPatch]);

  const handleHeaderPointerDown = (event, note) => {
    if (event.button !== 0 && event.pointerType === "mouse") {
      return;
    }
    if (event.target.closest(INTERACTIVE_DRAG_GUARD_SELECTOR)) {
      return;
    }

    event.preventDefault();
    setOpenColorNoteId(null);

    const el = noteElementRefs.current.get(note.id);
    const rect = el ? el.getBoundingClientRect() : null;
    const noteWidth = rect && rect.width > 0 ? rect.width : note.resolvedWidth;
    const noteHeight =
      rect && rect.height > 0 ? rect.height : note.resolvedHeight;

    const targetZIndex = bringNoteToFront(note, false);

    if (saveTimersRef.current.has(note.id)) {
      clearTimeout(saveTimersRef.current.get(note.id));
      saveTimersRef.current.delete(note.id);
    }

    setDragState({
      noteId: note.id,
      startClientX: event.clientX,
      startClientY: event.clientY,
      originX: note.resolvedX,
      originY: note.resolvedY,
      currentX: note.resolvedX,
      currentY: note.resolvedY,
      noteWidth,
      noteHeight,
      targetZIndex,
      moved: false,
    });
  };

  const handleToggleMinimize = (note) => {
    const nextMin = !note.isMinimized;
    const bounds = getFloatingWorkspaceBounds();
    const dims = getEstimatedFloatingDimensions(nextMin);
    const clamped = clampNoteCoordinates({
      x: note.resolvedX,
      y: note.resolvedY,
      width: dims.width,
      height: dims.height,
      bounds,
    });

    const patch = {
      isMinimized: nextMin,
      floatingX: clamped.x,
      floatingY: clamped.y,
      floatingZIndex: maxZIndex + 1,
    };

    setLocalOverrides((prev) => ({
      ...prev,
      [note.id]: {
        ...(prev[note.id] || {}),
        ...patch,
      },
    }));

    persistFloatingPatch(note.id, patch, 0);
  };

  const handleDeactivateFloating = (note) => {
    setOpenColorNoteId(null);
    if (saveTimersRef.current.has(note.id)) {
      clearTimeout(saveTimersRef.current.get(note.id));
      saveTimersRef.current.delete(note.id);
    }

    setLocalOverrides((prev) => ({
      ...prev,
      [note.id]: {
        ...(prev[note.id] || {}),
        isFloating: false,
      },
    }));

    persistFloatingPatch(note.id, { isFloating: false }, 0);
  };

  const handleTogglePin = async (note) => {
    if (busyNoteId === note.id) {
      return;
    }
    setBusyNoteId(note.id);
    try {
      await togglePinNote({ variables: { noteId: note.id } });
    } catch {
      // Keep UI responsive
    } finally {
      setBusyNoteId(null);
    }
  };

  const handleColorChange = async (note, nextColor) => {
    if (busyNoteId === note.id || note.color === nextColor) {
      return;
    }
    setOpenColorNoteId(null);
    setBusyNoteId(note.id);
    try {
      await updateNote({
        variables: {
          noteId: note.id,
          input: { color: nextColor },
        },
      });
    } catch {
      // Keep UI responsive
    } finally {
      setBusyNoteId(null);
    }
  };

  const handleSaveEditedNote = async (updates) => {
    if (!editingNote || updatingNote) {
      return;
    }
    setEditModalError("");
    try {
      await updateNote({
        variables: {
          noteId: editingNote.id,
          input: updates,
        },
      });
      setEditingNote(null);
    } catch (err) {
      setEditModalError(
        err?.graphQLErrors?.[0]?.message ||
          "Unable to save note changes. Please try again."
      );
    }
  };

  if (resolvedNotes.length === 0 && !editingNote) {
    return null;
  }

  return (
    <>
      {resolvedNotes.length > 0 && (
        <div
          className="floating-notes-layer"
          aria-label="Global floating sticky notes"
        >
          {resolvedNotes.map((note) => {
            const colorMeta = getNoteColorMeta(note.color);
            const isDragging = dragState?.noteId === note.id;
            const isBusy = busyNoteId === note.id;

            return (
              <article
                key={note.id}
                ref={(el) => {
                  if (el) {
                    noteElementRefs.current.set(note.id, el);
                  } else {
                    noteElementRefs.current.delete(note.id);
                  }
                }}
                className={`note-card floating-note-card ${
                  isDragging ? "floating-note-card--dragging" : ""
                } ${note.isMinimized ? "floating-note-card--minimized" : ""} ${
                  note.isPinned ? "note-card--pinned" : ""
                }`}
                style={{
                  left: `${note.resolvedX}px`,
                  top: `${note.resolvedY}px`,
                  width: `${note.resolvedWidth}px`,
                  zIndex: note.resolvedZIndex,
                  backgroundColor: colorMeta.value,
                  borderColor: colorMeta.border,
                }}
                onPointerDown={() => {
                  if (!isDragging) {
                    bringNoteToFront(note, true);
                  }
                }}
                aria-label={`Floating note ${note.title || "Untitled"}`}
              >
                <div
                  className="floating-note-header"
                  onPointerDown={(e) => handleHeaderPointerDown(e, note)}
                  title="Drag to move sticky note"
                >
                  <div className="floating-note-drag-title">
                    <GripHorizontal
                      size={14}
                      className="floating-note-grip"
                      aria-hidden="true"
                    />
                    <h4 className="floating-note-title">
                      {note.title || "Untitled note"}
                    </h4>
                  </div>

                  <div className="floating-note-header-actions" data-no-drag="true">
                    <button
                      type="button"
                      className={`note-card-pin floating-note-btn ${
                        note.isPinned ? "note-card-pin--active" : ""
                      }`}
                      title={note.isPinned ? "Unpin note" : "Pin note"}
                      aria-label={note.isPinned ? "Unpin note" : "Pin note"}
                      disabled={isBusy}
                      onClick={() => handleTogglePin(note)}
                    >
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill={note.isPinned ? "currentColor" : "none"}
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M12 17v5" />
                        <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
                      </svg>
                    </button>

                    <button
                      type="button"
                      className="note-action-btn floating-note-btn"
                      title={note.isMinimized ? "Expand note" : "Minimize note"}
                      aria-label={
                        note.isMinimized ? "Expand note" : "Minimize note"
                      }
                      onClick={() => handleToggleMinimize(note)}
                    >
                      {note.isMinimized ? (
                        <ChevronDown size={14} aria-hidden="true" />
                      ) : (
                        <ChevronUp size={14} aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      className="note-action-btn floating-note-btn"
                      title="Close floating note"
                      aria-label="Close floating note"
                      onClick={() => handleDeactivateFloating(note)}
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {!note.isMinimized && (
                  <>
                    {note.content && (
                      <p className="note-card-content floating-note-content">
                        {note.content}
                      </p>
                    )}

                    {Array.isArray(note.labels) && note.labels.length > 0 && (
                      <div className="note-card-labels">
                        {note.labels.map((lbl) => (
                          <span key={lbl} className="note-card-label-pill">
                            {lbl}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="note-card-actions" data-no-drag="true">
                      <div className="note-card-color-wrap">
                        <button
                          type="button"
                          className="note-action-btn"
                          title="Change color"
                          aria-label="Change floating note color"
                          disabled={isBusy}
                          onClick={() =>
                            setOpenColorNoteId((prev) =>
                              prev === note.id ? null : note.id
                            )
                          }
                        >
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
                            <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
                            <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
                            <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
                            <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
                          </svg>
                        </button>

                        {openColorNoteId === note.id && (
                          <div
                            className="note-color-popover"
                            role="group"
                            aria-label="Floating note colors"
                          >
                            {NOTE_COLORS.map((swatch) => (
                              <button
                                key={swatch.value}
                                type="button"
                                className={`notes-color-swatch notes-color-swatch--sm ${
                                  note.color === swatch.value
                                    ? "notes-color-swatch--active"
                                    : ""
                                }`}
                                style={{ backgroundColor: swatch.value }}
                                title={swatch.label}
                                aria-label={`Set color ${swatch.label}`}
                                disabled={isBusy}
                                onClick={() => handleColorChange(note, swatch.value)}
                              />
                            ))}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        className="note-action-btn"
                        title="Edit note"
                        aria-label="Edit floating note"
                        disabled={isBusy}
                        onClick={() => {
                          setOpenColorNoteId(null);
                          setEditModalError("");
                          setEditingNote(note);
                        }}
                      >
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                        </svg>
                      </button>
                    </div>
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}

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
        onSave={handleSaveEditedNote}
      />
    </>
  );
}
