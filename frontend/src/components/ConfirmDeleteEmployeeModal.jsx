import { useEffect } from "react";

export default function ConfirmDeleteEmployeeModal({
  employee,
  loading,
  errorMessage,
  onClose,
  onConfirm,
}) {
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

  if (!employee) {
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
        aria-labelledby="confirm-delete-employee-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="db-modal-header">
          <div>
            <h3 id="confirm-delete-employee-title">
              Permanently Delete Employee
            </h3>
            <p>Confirm permanent account removal.</p>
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
                <strong>{employee.name}</strong>
                <span>{employee.email}</span>
              </div>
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
          </div>

          <p className="db-confirm-message">
            Are you sure you want to permanently delete this employee? This
            action cannot be undone.
          </p>

          <p className="db-delete-warning-note">
            The employee&apos;s account details, login credentials, and personal
            information will be permanently erased from the database. Any
            historical tasks or daily work entries will be retained without
            personal employee details.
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
              "Delete Permanently"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
