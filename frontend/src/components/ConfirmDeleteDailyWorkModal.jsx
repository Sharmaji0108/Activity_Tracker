import { useEffect } from "react";

function formatUtcDate(dateValue) {
  if (!dateValue) {
    return "—";
  }
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export default function ConfirmDeleteDailyWorkModal({
  entry,
  isAdmin,
  loading,
  errorMessage,
  onClose,
  onConfirm,
}) {
  useEffect(() => {
    if (!entry) {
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
  }, [entry, loading, onClose]);

  if (!entry) {
    return null;
  }

  const snippet = entry.description?.trim()
    ? entry.description.trim().slice(0, 100) +
      (entry.description.trim().length > 100 ? "..." : "")
    : "—";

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
        aria-labelledby="confirm-delete-dw-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="db-modal-header">
          <div>
            <h3 id="confirm-delete-dw-title">Delete Daily Work Entry?</h3>
            <p>Confirm permanent daily work removal.</p>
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
            <strong>
              {formatUtcDate(entry.workDate)}
              {isAdmin && entry.user?.name ? ` · ${entry.user.name}` : ""}
            </strong>
            <span>{snippet}</span>
          </div>

          <p className="db-confirm-message">
            Are you sure you want to permanently delete this daily work entry?
            This action cannot be undone.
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
