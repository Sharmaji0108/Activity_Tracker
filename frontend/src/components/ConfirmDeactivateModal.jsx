import { useEffect } from "react";

export default function ConfirmDeactivateModal({
  pendingChange,
  loading,
  errorMessage,
  onClose,
  onConfirm,
}) {
  const employee = pendingChange?.employee || null;
  const newStatus = pendingChange?.newStatus || null;
  const isDeactivating = newStatus === "INACTIVE";

  useEffect(() => {
    if (!employee) {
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
  }, [employee, loading, onClose]);

  if (!employee || !newStatus) {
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
        aria-labelledby="confirm-status-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="db-modal-header">
          <div>
            <h3 id="confirm-status-title">
              {isDeactivating ? "Deactivate Employee" : "Activate Employee"}
            </h3>
            <p>Confirm employee account status change.</p>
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
            <strong>{employee.name}</strong>
            <span>{employee.email}</span>
          </div>

          <div className="db-status-transition">
            <div>
              <span className="db-status-transition-label">Current Status</span>
              <span
                className={`db-status-badge ${
                  employee.status === "ACTIVE"
                    ? "db-status-badge--active"
                    : "db-status-badge--inactive"
                }`}
              >
                {employee.status}
              </span>
            </div>

            <span className="db-status-arrow" aria-hidden="true">
              →
            </span>

            <div>
              <span className="db-status-transition-label">New Status</span>
              <span
                className={`db-status-badge ${
                  newStatus === "ACTIVE"
                    ? "db-status-badge--active"
                    : "db-status-badge--inactive"
                }`}
              >
                {newStatus}
              </span>
            </div>
          </div>

          <p className="db-confirm-message">
            {isDeactivating
              ? "Are you sure you want to deactivate this employee's account? The employee will no longer be able to log in or access the application."
              : "Are you sure you want to activate this employee's account?"}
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
            className={`db-btn ${
              isDeactivating ? "db-btn-danger" : "db-btn-success"
            }`}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? (
              <>
                <span className="spinner spinner--white" aria-hidden="true" />
                <span>Updating...</span>
              </>
            ) : (
              "Confirm"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
