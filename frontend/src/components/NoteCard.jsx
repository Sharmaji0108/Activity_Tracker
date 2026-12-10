import { useState } from "react";
import { getNoteColorMeta, NOTE_COLORS } from "../utils/noteHelpers";

export default function NoteCard({
  note,
  isBusy,
  viewMode,
  onOpenEdit,
  onTogglePin,
  onChangeColor,
  onArchive,
  onRestore,
  onRequestDelete,
}) {
  const [showColorMenu, setShowColorMenu] = useState(false);
  const colorMeta = getNoteColorMeta(note.color);

  const handleCardKeyDown = (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onOpenEdit(note);
    }
  };

  return (
    <article
      className={`note-card ${
        viewMode === "list" ? "note-card--list" : ""
      } ${note.isPinned ? "note-card--pinned" : ""}`}
      style={{
        backgroundColor: colorMeta.value,
        borderColor: colorMeta.border,
      }}
      onClick={() => {
        setShowColorMenu(false);
        onOpenEdit(note);
      }}
      onKeyDown={handleCardKeyDown}
      tabIndex={0}
      role="button"
      aria-label={`Open note ${note.title || "Untitled"}`}
    >
      <div className="note-card-header">
        {note.title ? (
          <h4 className="note-card-title">{note.title}</h4>
        ) : (
          <span className="note-card-spacer" aria-hidden="true" />
        )}

        {!note.isArchived && (
          <button
            type="button"
            className={`note-card-pin ${
              note.isPinned ? "note-card-pin--active" : ""
            }`}
            title={note.isPinned ? "Unpin note" : "Pin note"}
            aria-label={note.isPinned ? "Unpin note" : "Pin note"}
            disabled={isBusy}
            onClick={(e) => {
              e.stopPropagation();
              onTogglePin(note);
            }}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill={note.isPinned ? "currentColor" : "none"}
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
      </div>

      {note.content && (
        <p className="note-card-content">{note.content}</p>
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

      {(() => {
        const linkedItems =
          Array.isArray(note.linkedEntities) && note.linkedEntities.length > 0
            ? note.linkedEntities
            : Array.isArray(note.linkedTasks)
            ? note.linkedTasks.map((task) => ({
                ...task,
                entityType: "TASK",
              }))
            : [];

        if (!linkedItems.length) {
          return null;
        }

        return (
          <div className="note-card-linked-tasks" aria-label="Linked tasks and daily work">
            {linkedItems.map((item) => {
              const isWork = item.entityType === "DAILY_WORK";
              const prefix = isWork ? "DAILY WORK" : "TASK";
              return (
                <span
                  key={`${item.entityType}:${item.id}`}
                  className={`note-card-task-pill ${
                    isWork ? "note-card-work-pill" : ""
                  }`}
                  title={`${prefix}: ${item.title}${
                    item.status ? ` (${item.status})` : ""
                  }`}
                >
                  {prefix}: {item.title}
                </span>
              );
            })}
          </div>
        );
      })()}

      <div
        className="note-card-actions"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="note-card-color-wrap">
          <button
            type="button"
            className="note-action-btn"
            title="Change color"
            aria-label="Change note color"
            disabled={isBusy}
            onClick={() => setShowColorMenu((prev) => !prev)}
          >
            <svg
              width="15"
              height="15"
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

          {showColorMenu && (
            <div className="note-color-popover" role="group" aria-label="Note colors">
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
                  onClick={() => {
                    setShowColorMenu(false);
                    if (note.color !== swatch.value) {
                      onChangeColor(note, swatch.value);
                    }
                  }}
                />
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          className="note-action-btn"
          title="Edit note"
          aria-label="Edit note"
          disabled={isBusy}
          onClick={() => onOpenEdit(note)}
        >
          <svg
            width="15"
            height="15"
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

        {note.isArchived ? (
          <button
            type="button"
            className="note-action-btn"
            title="Restore note"
            aria-label="Restore note"
            disabled={isBusy}
            onClick={() => onRestore(note)}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="1 4 1 10 7 10" />
              <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
            </svg>
          </button>
        ) : (
          <button
            type="button"
            className="note-action-btn"
            title="Archive note"
            aria-label="Archive note"
            disabled={isBusy}
            onClick={() => onArchive(note)}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="21 8 21 21 3 21 3 8" />
              <rect x="1" y="3" width="22" height="5" />
              <line x1="10" y1="12" x2="14" y2="12" />
            </svg>
          </button>
        )}

        <button
          type="button"
          className="note-action-btn note-action-btn--danger"
          title="Delete note"
          aria-label="Delete note"
          disabled={isBusy}
          onClick={() => onRequestDelete(note)}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
            <path d="M10 11v6" />
            <path d="M14 11v6" />
          </svg>
        </button>
      </div>
    </article>
  );
}
