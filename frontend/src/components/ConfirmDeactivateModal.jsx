import { useEffect } from "react";

export default function ConfirmDeactivateModal({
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
        aria-labelledby="confirm-deactivate-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="db-modal-header">
          <div>
            <h3 id="confirm-deactivate-title">Deactivate Employee</h3>
            <p>Confirm employee account deactivation.</p>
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

          <p className="db-confirm-message">
            Are you sure you want to deactivate this employee? They will no
            longer be able to log in or access the application.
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
                <span>Deactivating...</span>
              </>
            ) : (
              "Remove Employee"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
