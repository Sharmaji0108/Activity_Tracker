import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@apollo/client";
import { useAuth } from "../context/AuthContext";
import { CREATE_TASK_MUTATION } from "../graphql/mutations";
import { USERS_QUERY } from "../graphql/queries";

const PRIORITY_OPTIONS = ["LOW", "MEDIUM", "HIGH"];

function getFriendlyTaskError(error) {
  if (!error) {
    return "Unable to create task. Please try again.";
  }

  const gqlError = error.graphQLErrors?.[0];
  if (gqlError) {
    const code = gqlError.extensions?.code;
    if (code === "UNAUTHENTICATED") {
      return "Your session has expired. Please sign in again.";
    }
    if (code === "FORBIDDEN") {
      return (
        gqlError.message || "You are not authorized to perform this action."
      );
    }
    if (gqlError.message) {
      return gqlError.message;
    }
  }

  if (error.networkError) {
    return "Unable to reach the server. Please check your connection and try again.";
  }

  return "Unable to create task. Please check your input and try again.";
}

export default function CreateTaskModal({ isOpen, onClose, onSuccess }) {
  const { role } = useAuth();
  const isAdmin = role === "ADMIN";

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("MEDIUM");
  const [deadline, setDeadline] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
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
    return list.filter(
      (user) => user.role === "END_USER" && user.status === "ACTIVE"
    );
  }, [usersData]);

  const [createTask, { loading }] = useMutation(CREATE_TASK_MUTATION, {
    refetchQueries: ["Tasks"],
    awaitRefetchQueries: true,
  });

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setPriority("MEDIUM");
    setDeadline("");
    setAssignedTo("");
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

    if (!title.trim()) {
      errors.title = "Task title is required.";
    }

    if (!description.trim()) {
      errors.description = "Task description is required.";
    }

    if (!deadline) {
      errors.deadline = "Deadline is required.";
    } else {
      const parsed = new Date(`${deadline}T00:00:00.000Z`);
      if (Number.isNaN(parsed.getTime())) {
        errors.deadline = "Please select a valid deadline date.";
      }
    }

    if (isAdmin && !assignedTo) {
      errors.assignedTo = "Please select an active employee.";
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
      title: title.trim(),
      description: description.trim(),
      priority,
      deadline: new Date(`${deadline}T00:00:00.000Z`).toISOString(),
    };

    if (isAdmin) {
      input.assignedTo = assignedTo;
    }

    try {
      const { data } = await createTask({
        variables: { input },
      });

      const created = data?.createTask;
      resetForm();
      onSuccess(created);
      onClose();
    } catch (error) {
      setSubmitError(getFriendlyTaskError(error));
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
        aria-labelledby="create-task-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="db-modal-header">
          <div>
            <h3 id="create-task-title">Create Task</h3>
            <p>
              {isAdmin
                ? "Create and assign a new task to an active employee."
                : "Create a new task assigned to your account."}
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

            <div className="form-group">
              <label htmlFor="task-title" className="form-label">
                Task Title
              </label>
              <input
                id="task-title"
                name="title"
                type="text"
                placeholder="Enter task title"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (fieldErrors.title) {
                    setFieldErrors((prev) => ({ ...prev, title: "" }));
                  }
                }}
                className={`form-input ${
                  fieldErrors.title ? "form-input--error" : ""
                }`}
                disabled={loading}
              />
              {fieldErrors.title && (
                <p className="field-error">{fieldErrors.title}</p>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="task-description" className="form-label">
                Description
              </label>
              <textarea
                id="task-description"
                name="description"
                rows={3}
                placeholder="Describe the task requirements..."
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

            <div className="db-form-row">
              <div className="form-group">
                <label htmlFor="task-priority" className="form-label">
                  Priority
                </label>
                <select
                  id="task-priority"
                  name="priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="form-input"
                  disabled={loading}
                >
                  {PRIORITY_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="task-deadline" className="form-label">
                  Deadline
                </label>
                <input
                  id="task-deadline"
                  name="deadline"
                  type="date"
                  value={deadline}
                  onChange={(e) => {
                    setDeadline(e.target.value);
                    if (fieldErrors.deadline) {
                      setFieldErrors((prev) => ({ ...prev, deadline: "" }));
                    }
                  }}
                  className={`form-input ${
                    fieldErrors.deadline ? "form-input--error" : ""
                  }`}
                  disabled={loading}
                />
                {fieldErrors.deadline && (
                  <p className="field-error">{fieldErrors.deadline}</p>
                )}
              </div>
            </div>

            {isAdmin && (
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label htmlFor="task-assignee" className="form-label">
                  Assigned Employee
                </label>
                <select
                  id="task-assignee"
                  name="assignedTo"
                  value={assignedTo}
                  onChange={(e) => {
                    setAssignedTo(e.target.value);
                    if (fieldErrors.assignedTo) {
                      setFieldErrors((prev) => ({ ...prev, assignedTo: "" }));
                    }
                  }}
                  className={`form-input ${
                    fieldErrors.assignedTo ? "form-input--error" : ""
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
                {fieldErrors.assignedTo && (
                  <p className="field-error">{fieldErrors.assignedTo}</p>
                )}
              </div>
            )}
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
                  <span>Creating...</span>
                </>
              ) : (
                "Create Task"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
