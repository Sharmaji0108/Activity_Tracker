import { useEffect } from "react";

export default function ConfirmDeleteNoteModal({
  note,
  loading,
  errorMessage,
  onClose,
  onConfirm,
}) {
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

  const displayTitle = note.title?.trim() || "Untitled note";
  const snippet = note.content?.trim()
    ? note.content.trim().slice(0, 100) +
      (note.content.trim().length > 100 ? "..." : "")
    : "";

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
        className="db-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-delete-note-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="db-modal-header">
          <div>
            <h3 id="confirm-delete-note-title">Delete Note</h3>
            <p>Confirm permanent removal of your note.</p>
          </div>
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

        <div className="db-modal-body">
          {errorMessage && (
            <div className="alert-error" role="alert">
              {errorMessage}
            </div>
          )}

          <div className="db-confirm-target">
            <strong>{displayTitle}</strong>
            {snippet && <span>{snippet}</span>}
          </div>

          <p className="db-confirm-message">
            Are you sure you want to permanently delete this note? This action
            cannot be undone.
          </p>
        </div>

        <div className="db-modal-footer">
          <button
            type="button"
            className="db-btn db-btn-secondary"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </button>
          <button
            type="button"
            className="db-btn db-btn-danger"
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? (
              <>
                <span className="spinner spinner--white" aria-hidden="true" />
                <span>Deleting...</span>
              </>
            ) : (
              "Delete"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
