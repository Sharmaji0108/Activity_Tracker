import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@apollo/client";
import { Link } from "react-router-dom";
import { NotebookPen, Trash2 } from "lucide-react";
import ConfirmDeleteTaskModal from "../components/ConfirmDeleteTaskModal";
import CreateTaskModal from "../components/CreateTaskModal";
import EntityNotesModal from "../components/EntityNotesModal";
import UserAvatar from "../components/UserAvatar";
import { useAuth } from "../context/AuthContext";
import {
  DELETE_TASK_MUTATION,
  UPDATE_TASK_STATUS_MUTATION,
} from "../graphql/mutations";
import { TASKS_QUERY, USERS_QUERY } from "../graphql/queries";

const TASK_STATUSES = ["PENDING", "IN_PROGRESS", "COMPLETED", "ON_HOLD"];

function formatDate(dateValue) {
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
  }).format(date);
}

function getStatusBadgeClass(status) {
  switch (status) {
    case "COMPLETED":
      return "db-badge--completed";
    case "IN_PROGRESS":
      return "db-badge--progress";
    case "ON_HOLD":
      return "db-badge--hold";
    default:
      return "db-badge--pending";
  }
}

function getPriorityBadgeClass(priority) {
  switch (priority) {
    case "HIGH":
      return "db-priority--high";
    case "LOW":
      return "db-priority--low";
    default:
      return "db-priority--medium";
  }
}

function getFriendlyError(error, fallback) {
  if (!error) {
    return "";
  }
  const gqlError = error.graphQLErrors?.[0];
  if (gqlError?.message) {
    return gqlError.message;
  }
  if (error.networkError) {
    return "Unable to reach the server. Please check your connection and try again.";
  }
  return fallback;
}

export default function Tasks() {
  const { role, user } = useAuth();
  const isAdmin = role === "ADMIN";

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [pendingDeleteTask, setPendingDeleteTask] = useState(null);
  const [deleteModalError, setDeleteModalError] = useState("");
  const [notesTarget, setNotesTarget] = useState(null);
  const [feedback, setFeedback] = useState({ type: "", message: "" });
  const [updatingTaskId, setUpdatingTaskId] = useState(null);

  const queryVariables = useMemo(() => {
    const vars = {};
    if (statusFilter) {
      vars.status = statusFilter;
    }
    if (isAdmin && assigneeFilter) {
      vars.assignedTo = assigneeFilter;
    }
    return vars;
  }, [statusFilter, isAdmin, assigneeFilter]);

  // Unfiltered query drives summary cards; backend automatically scopes END_USER to own tasks.
  const { data: allTasksData, refetch: refetchSummary } = useQuery(TASKS_QUERY, {
    fetchPolicy: "cache-and-network",
  });

  const {
    data: filteredData,
    loading,
    error,
    refetch: refetchFiltered,
  } = useQuery(TASKS_QUERY, {
    variables: queryVariables,
    fetchPolicy: "cache-and-network",
  });

  const { data: usersData } = useQuery(USERS_QUERY, {
    skip: !isAdmin,
    fetchPolicy: "cache-and-network",
  });

  const employees = useMemo(() => {
    const allUsers = usersData?.users || [];
    return allUsers.filter((u) => u.role === "END_USER");
  }, [usersData]);

  const [updateTaskStatus] = useMutation(UPDATE_TASK_STATUS_MUTATION, {
    refetchQueries: ["Tasks"],
    awaitRefetchQueries: true,
  });

  const [deleteTask, { loading: deletingTask }] = useMutation(
    DELETE_TASK_MUTATION,
    {
      update(cache, { data: mutationData }, { variables }) {
        if (!mutationData?.deleteTask || !variables?.taskId) {
          return;
        }
        const evictedId = cache.identify({
          __typename: "Task",
          id: variables.taskId,
        });
        if (evictedId) {
          cache.evict({ id: evictedId });
          cache.gc();
        }
      },
      refetchQueries: ["Tasks", "DailyWorkEntries"],
      awaitRefetchQueries: true,
    }
  );

  const summary = useMemo(() => {
    const source = allTasksData?.tasks || [];
    return {
      total: source.length,
      pending: source.filter((t) => t.status === "PENDING").length,
      inProgress: source.filter((t) => t.status === "IN_PROGRESS").length,
      completed: source.filter((t) => t.status === "COMPLETED").length,
    };
  }, [allTasksData]);

  const visibleTasks = useMemo(() => {
    const list = filteredData?.tasks || [];
    const query = searchTerm.trim().toLowerCase();
    if (!query) {
      return list;
    }
    return list.filter((task) => task.title.toLowerCase().includes(query));
  }, [filteredData, searchTerm]);

  const handleRefresh = async () => {
    setFeedback({ type: "", message: "" });
    await Promise.all([refetchSummary(), refetchFiltered()]);
  };

  const handleTaskCreated = (createdTask) => {
    setFeedback({
      type: "success",
      message: createdTask?.title
        ? `Task "${createdTask.title}" has been created successfully.`
        : "Task created successfully.",
    });
  };

  const handleStatusChange = async (task, newStatus) => {
    if (newStatus === task.status) {
      return;
    }

    setFeedback({ type: "", message: "" });
    setUpdatingTaskId(task.id);

    try {
      await updateTaskStatus({
        variables: {
          taskId: task.id,
          status: newStatus,
        },
      });
      setFeedback({
        type: "success",
        message: `Updated "${task.title}" status to ${newStatus}.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: getFriendlyError(
          err,
          "Unable to update task status. Please try again."
        ),
      });
    } finally {
      setUpdatingTaskId(null);
    }
  };

  const handleConfirmDeleteTask = async () => {
    if (!pendingDeleteTask || deletingTask) {
      return;
    }

    const targetTask = pendingDeleteTask;
    setDeleteModalError("");
    setFeedback({ type: "", message: "" });

    try {
      const { data: result } = await deleteTask({
        variables: { taskId: targetTask.id },
      });

      if (!result?.deleteTask) {
        setDeleteModalError("Unable to delete task. Please try again.");
        return;
      }

      setPendingDeleteTask(null);
      setFeedback({
        type: "success",
        message: `Task "${targetTask.title}" has been permanently deleted.`,
      });
    } catch (err) {
      setDeleteModalError(
        getFriendlyError(err, "Unable to delete task. Please try again.")
      );
    }
  };

  const summaryCards = [
    {
      label: isAdmin ? "Total Tasks" : "My Total Tasks",
      value: summary.total,
    },
    { label: "Pending", value: summary.pending },
    { label: "In Progress", value: summary.inProgress },
    { label: "Completed", value: summary.completed },
  ];

  return (
    <>
      <section className="db-page-header">
        <div>
          <h2 className="db-page-title">
            {isAdmin ? "Task Management" : "My Tasks"}
          </h2>
          <p className="db-page-subtitle">
            {isAdmin
              ? "Create, assign, and monitor employee tasks."
              : "View and manage your assigned tasks."}
          </p>
        </div>

        <div className="db-page-actions">
          <button
            type="button"
            className="db-btn db-btn-secondary"
            onClick={handleRefresh}
            disabled={loading}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
            <span>{loading ? "Refreshing..." : "Refresh"}</span>
          </button>

          <button
            type="button"
            className="db-btn db-btn-primary"
            onClick={() => {
              setFeedback({ type: "", message: "" });
              setIsModalOpen(true);
            }}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span>Create Task</span>
          </button>
        </div>
      </section>

      <section className="db-stats-grid" aria-label="Task summary">
        {summaryCards.map((card) => (
          <article key={card.label} className="db-stat-card">
            <div className="db-stat-top">
              <span className="db-stat-label">{card.label}</span>
            </div>
            <div className="db-stat-value">{card.value}</div>
          </article>
        ))}
      </section>

      {feedback.message && (
        <div
          className={
            feedback.type === "error"
              ? "db-alert-error db-alert-banner"
              : "db-alert-success"
          }
          role={feedback.type === "error" ? "alert" : "status"}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            className="db-alert-dismiss"
            onClick={() => setFeedback({ type: "", message: "" })}
            aria-label="Dismiss message"
          >
            ✕
          </button>
        </div>
      )}

      <section className="db-section-card">
        <div className="db-toolbar">
          <div className="db-search-box">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="db-search-icon"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="search"
              className="db-search-input"
              placeholder="Search tasks by title..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label="Search tasks by title"
            />
          </div>

          <div className="db-filter-group">
            <select
              className="db-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by task status"
            >
              <option value="">All Statuses</option>
              {TASK_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>

            {isAdmin && (
              <select
                className="db-select"
                value={assigneeFilter}
                onChange={(e) => setAssigneeFilter(e.target.value)}
                aria-label="Filter by assigned employee"
              >
                <option value="">All Employees</option>
                {employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employee.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {loading && !filteredData ? (
          <div className="db-state-box">
            <div className="spinner" aria-hidden="true" />
            <span>Loading tasks...</span>
          </div>
        ) : error && !filteredData ? (
          <div className="db-alert-error" role="alert">
            <div>
              <strong>Unable to load tasks</strong>
              <p>
                {getFriendlyError(error, "Failed to load tasks. Please try again.")}
              </p>
            </div>
            <button
              type="button"
              className="db-btn db-btn-secondary"
              onClick={handleRefresh}
            >
              Try Again
            </button>
          </div>
        ) : visibleTasks.length === 0 ? (
          <div className="db-empty-state">
            <h4>No tasks found</h4>
            <p>
              {searchTerm.trim() || statusFilter || assigneeFilter
                ? "No tasks match your current search or filter criteria."
                : "No tasks exist yet. Click Create Task to get started."}
            </p>
          </div>
        ) : (
          <div className="db-table-wrap">
            <table className="db-table">
              <thead>
                <tr>
                  <th>Task</th>
                  {isAdmin ? (
                    <>
                      <th>Assigned To</th>
                      <th>Created By</th>
                    </>
                  ) : (
                    <th>Description</th>
                  )}
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Deadline</th>
                  <th>Created At</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleTasks.map((task) => {
                  const canUpdateStatus =
                    isAdmin || task.assignedTo?.id === user?.id;
                  const canDeleteTask =
                    isAdmin || task.assignedTo?.id === user?.id;
                  const isUpdating = updatingTaskId === task.id;
                  const isRowBusy = isUpdating || deletingTask;

                  return (
                    <tr key={task.id}>
                      <td data-label="Task">
                        <div className="db-task-title-cell">
                          <Link
                            to={`${isAdmin ? "/admin/tasks" : "/employee/tasks"}/${task.id}`}
                            className="db-table-name db-task-title-link"
                          >
                            {task.title}
                          </Link>
                          {isAdmin && task.description && (
                            <span className="db-task-desc">{task.description}</span>
                          )}
                        </div>
                      </td>

                      {isAdmin ? (
                        <>
                          <td data-label="Assigned To">
                            <div className="db-table-user">
                              <UserAvatar user={task.assignedTo} size="sm" />
                              <span>{task.assignedTo?.name || "—"}</span>
                            </div>
                          </td>
                          <td data-label="Created By" className="db-table-muted">
                            {task.createdBy?.name || "—"}
                          </td>
                        </>
                      ) : (
                        <td data-label="Description" className="db-table-muted">
                          <span className="db-task-desc-inline">
                            {task.description}
                          </span>
                        </td>
                      )}

                      <td data-label="Priority">
                        <span
                          className={`db-status-badge ${getPriorityBadgeClass(
                            task.priority
                          )}`}
                        >
                          {task.priority}
                        </span>
                      </td>

                      <td data-label="Status">
                        <span
                          className={`db-status-badge ${getStatusBadgeClass(
                            task.status
                          )}`}
                        >
                          {task.status}
                        </span>
                      </td>

                      <td data-label="Deadline" className="db-table-muted">
                        {formatDate(task.deadline)}
                      </td>

                      <td data-label="Created At" className="db-table-muted">
                        {formatDate(task.createdAt)}
                      </td>

                      <td data-label="Action">
                        <div className="db-task-action-cell">
                          <select
                            className="db-status-select"
                            value={task.status}
                            disabled={!canUpdateStatus || isRowBusy}
                            onChange={(e) =>
                              handleStatusChange(task, e.target.value)
                            }
                            aria-label={`Update status for ${task.title}`}
                          >
                            {TASK_STATUSES.map((statusOption) => (
                              <option key={statusOption} value={statusOption}>
                                {statusOption}
                              </option>
                            ))}
                          </select>

                          {canDeleteTask && (
                            <button
                              type="button"
                              className="db-icon-btn db-icon-btn--danger"
                              title="Delete Task"
                              aria-label={`Delete task ${task.title}`}
                              disabled={isRowBusy}
                              onClick={() => {
                                setDeleteModalError("");
                                setFeedback({ type: "", message: "" });
                                setPendingDeleteTask(task);
                              }}
                            >
                              <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                            </button>
                          )}

                          <button
                            type="button"
                            className="db-icon-btn db-icon-btn--note"
                            title="Task Notes"
                            aria-label={`Open notes for task ${task.title}`}
                            disabled={deletingTask}
                            onClick={() =>
                              setNotesTarget({
                                entityType: "TASK",
                                id: task.id,
                                title: task.title,
                                status: task.status || null,
                                date: task.deadline || null,
                              })
                            }
                          >
                            <NotebookPen size={15} strokeWidth={2} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <CreateTaskModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={handleTaskCreated}
      />

      <ConfirmDeleteTaskModal
        task={pendingDeleteTask}
        loading={deletingTask}
        errorMessage={deleteModalError}
        onClose={() => {
          if (!deletingTask) {
            setPendingDeleteTask(null);
            setDeleteModalError("");
          }
        }}
        onConfirm={handleConfirmDeleteTask}
      />

      <EntityNotesModal
        target={notesTarget}
        onClose={() => setNotesTarget(null)}
      />
    </>
  );
}
