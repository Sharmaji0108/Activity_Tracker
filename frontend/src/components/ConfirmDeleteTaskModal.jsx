import { useEffect } from "react";

export default function ConfirmDeleteTaskModal({
  task,
  loading,
  errorMessage,
  onClose,
  onConfirm,
}) {
  useEffect(() => {
    if (!task) {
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
  }, [task, loading, onClose]);

  if (!task) {
    return null;
  }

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
        aria-labelledby="confirm-delete-task-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="db-modal-header">
          <div>
            <h3 id="confirm-delete-task-title">Delete Task?</h3>
            <p>Confirm permanent task deletion.</p>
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
            <div className="db-confirm-target-row">
              <div>
                <strong>{task.title}</strong>
                <span>
                  Assigned to {task.assignedTo?.name || "—"} &middot;{" "}
                  {task.status}
                </span>
              </div>
            </div>
          </div>

          <p className="db-confirm-message">
            Are you sure you want to permanently delete this task? This action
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
