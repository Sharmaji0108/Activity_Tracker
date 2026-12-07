import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@apollo/client";
import { useAuth } from "../context/AuthContext";
import { CREATE_DAILY_WORK_ENTRY_MUTATION } from "../graphql/mutations";
import { TASKS_QUERY, USERS_QUERY } from "../graphql/queries";

function getTodayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getFriendlyEntryError(error) {
  if (!error) {
    return "Unable to submit daily work entry. Please try again.";
  }

  const gqlError = error.graphQLErrors?.[0];
  if (gqlError) {
    const code = gqlError.extensions?.code;
    if (code === "UNAUTHENTICATED") {
      return "Your session has expired. Please sign in again.";
    }
    if (code === "FORBIDDEN") {
      return (
        gqlError.message ||
        "You are not authorized to record this daily work entry."
      );
    }
    if (gqlError.message) {
      return gqlError.message;
    }
  }

  if (error.networkError) {
    return "Unable to reach the server. Please check your connection and try again.";
  }

  return "Unable to submit daily work entry. Please check your input and try again.";
}

export default function CreateDailyWorkEntryModal({
  isOpen,
  onClose,
  onSuccess,
}) {
  const { role, user } = useAuth();
  const isAdmin = role === "ADMIN";

  const [selectedUserId, setSelectedUserId] = useState("");
  const [taskId, setTaskId] = useState("");
  const [description, setDescription] = useState("");
  const [workDate, setWorkDate] = useState(getTodayDateString);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState("");

  const {
    data: usersData,
    loading: usersLoading,
    error: usersError,
  } = useQuery(USERS_QUERY, {
    skip: !isAdmin || !isOpen,
    fetchPolicy: "cache-and-network",
  });

  const activeEmployees = useMemo(() => {
    const list = usersData?.users || [];
    return list.filter((u) => u.role === "END_USER" && u.status === "ACTIVE");
  }, [usersData]);

  const {
    data: tasksData,
    loading: tasksLoading,
    error: tasksError,
  } = useQuery(TASKS_QUERY, {
    variables: isAdmin ? { assignedTo: selectedUserId } : {},
    skip: !isOpen || (isAdmin && !selectedUserId),
    fetchPolicy: "cache-and-network",
  });

  const availableTasks = useMemo(() => {
    const list = tasksData?.tasks || [];
    const targetEmployeeId = isAdmin ? selectedUserId : user?.id;
    if (!targetEmployeeId) {
      return [];
    }
    return list.filter((t) => t.assignedTo?.id === targetEmployeeId);
  }, [tasksData, isAdmin, selectedUserId, user]);

  const [createDailyWorkEntry, { loading }] = useMutation(
    CREATE_DAILY_WORK_ENTRY_MUTATION,
    {
      refetchQueries: ["DailyWorkEntries"],
      awaitRefetchQueries: true,
    }
  );

  const resetForm = () => {
    setSelectedUserId("");
    setTaskId("");
    setDescription("");
    setWorkDate(getTodayDateString());
    setFieldErrors({});
    setSubmitError("");
  };

  useEffect(() => {
    if (!isOpen) {
      resetForm();
      return;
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
  }, [isOpen, loading, onClose]);

  if (!isOpen) {
    return null;
  }

  const validateForm = () => {
    const errors = {};

    if (isAdmin && !selectedUserId) {
      errors.userId = "Please select an active employee.";
    }

    if (!description.trim()) {
      errors.description = "Work description is required.";
    }

    if (!workDate) {
      errors.workDate = "Work date is required.";
    } else {
      const parsed = new Date(`${workDate}T00:00:00.000Z`);
      if (Number.isNaN(parsed.getTime())) {
        errors.workDate = "Please select a valid work date.";
      }
    }

    if (taskId) {
      const targetEmployeeId = isAdmin ? selectedUserId : user?.id;
      const matchingTask = availableTasks.find((t) => t.id === taskId);
      if (!matchingTask || matchingTask.assignedTo?.id !== targetEmployeeId) {
        errors.taskId =
          "Selected task must be assigned to the selected employee.";
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitError("");

    if (!validateForm()) {
      return;
    }

    const input = {
      description: description.trim(),
      workDate: new Date(`${workDate}T00:00:00.000Z`).toISOString(),
    };

    if (isAdmin) {
      input.userId = selectedUserId;
    }

    if (taskId) {
      input.taskId = taskId;
    }

    try {
      const { data } = await createDailyWorkEntry({
        variables: { input },
      });

      const created = data?.createDailyWorkEntry;
      resetForm();
      onSuccess(created);
      onClose();
    } catch (error) {
      setSubmitError(getFriendlyEntryError(error));
    }
  };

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
        aria-labelledby="create-entry-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="db-modal-header">
          <div>
            <h3 id="create-entry-title">Add Work Entry</h3>
            <p>
              {isAdmin
                ? "Record a daily work entry on behalf of an active employee."
                : "Record a daily work entry for your account."}
            </p>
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

        <form onSubmit={handleSubmit} noValidate>
          <div className="db-modal-body">
            {submitError && (
              <div className="alert-error" role="alert">
                {submitError}
              </div>
            )}

            {isAdmin && (
              <div className="form-group">
                <label htmlFor="entry-employee" className="form-label">
                  Employee
                </label>
                <select
                  id="entry-employee"
                  name="userId"
                  value={selectedUserId}
                  onChange={(e) => {
                    setSelectedUserId(e.target.value);
                    setTaskId("");
                    if (fieldErrors.userId || fieldErrors.taskId) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        userId: "",
                        taskId: "",
                      }));
                    }
                  }}
                  className={`form-input ${
                    fieldErrors.userId ? "form-input--error" : ""
                  }`}
                  disabled={loading || usersLoading}
                >
                  <option value="">
                    {usersLoading
                      ? "Loading active employees..."
                      : activeEmployees.length === 0
                      ? "No active employees available"
                      : "Select an employee"}
                  </option>
                  {activeEmployees.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.name} ({employee.email})
                    </option>
                  ))}
                </select>
                {usersError && (
                  <p className="field-error">
                    Unable to load employees list. Please try again.
                  </p>
                )}
                {fieldErrors.userId && (
                  <p className="field-error">{fieldErrors.userId}</p>
                )}
              </div>
            )}

            <div className="form-group">
              <label htmlFor="entry-description" className="form-label">
                Work Description
              </label>
              <textarea
                id="entry-description"
                name="description"
                rows={3}
                placeholder="Describe the work completed..."
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (fieldErrors.description) {
                    setFieldErrors((prev) => ({ ...prev, description: "" }));
                  }
                }}
                className={`form-input form-textarea ${
                  fieldErrors.description ? "form-input--error" : ""
                }`}
                disabled={loading}
              />
              {fieldErrors.description && (
                <p className="field-error">{fieldErrors.description}</p>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="entry-work-date" className="form-label">
                Work Date
              </label>
              <input
                id="entry-work-date"
                name="workDate"
                type="date"
                value={workDate}
                onChange={(e) => {
                  setWorkDate(e.target.value);
                  if (fieldErrors.workDate) {
                    setFieldErrors((prev) => ({ ...prev, workDate: "" }));
                  }
                }}
                className={`form-input ${
                  fieldErrors.workDate ? "form-input--error" : ""
                }`}
                disabled={loading}
              />
              {fieldErrors.workDate && (
                <p className="field-error">{fieldErrors.workDate}</p>
              )}
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="entry-task" className="form-label">
                Related Task (Optional)
              </label>
              <select
                id="entry-task"
                name="taskId"
                value={taskId}
                onChange={(e) => {
                  setTaskId(e.target.value);
                  if (fieldErrors.taskId) {
                    setFieldErrors((prev) => ({ ...prev, taskId: "" }));
                  }
                }}
                className={`form-input ${
                  fieldErrors.taskId ? "form-input--error" : ""
                }`}
                disabled={
                  loading || tasksLoading || (isAdmin && !selectedUserId)
                }
              >
                <option value="">
                  {isAdmin && !selectedUserId
                    ? "Select an employee first"
                    : tasksLoading
                    ? "Loading tasks..."
                    : "None (General Work)"}
                </option>
                {availableTasks.map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.title}
                  </option>
                ))}
              </select>
              {tasksError && (
                <p className="field-error">
                  Unable to load tasks list. You can still submit general work.
                </p>
              )}
              {fieldErrors.taskId && (
                <p className="field-error">{fieldErrors.taskId}</p>
              )}
            </div>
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
              type="submit"
              className="db-btn db-btn-primary"
              disabled={loading || (isAdmin && usersLoading)}
            >
              {loading ? (
                <>
                  <span className="spinner spinner--white" aria-hidden="true" />
                  <span>Submitting...</span>
                </>
              ) : (
                "Submit Work Entry"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
