import { useMemo, useState } from "react";
import { useQuery } from "@apollo/client";
import CreateDailyWorkEntryModal from "../components/CreateDailyWorkEntryModal";
import { getUserInitials } from "../components/Navbar";
import WorkDescriptionPreview from "../components/WorkDescriptionPreview";
import { useAuth } from "../context/AuthContext";
import {
  DAILY_WORK_ENTRIES_QUERY,
  TASKS_QUERY,
  USERS_QUERY,
} from "../graphql/queries";

function formatDate(dateValue, useUtc = false) {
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
    ...(useUtc ? { timeZone: "UTC" } : {}),
  }).format(date);
}

function getFriendlyError(error) {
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
  return "Failed to load daily work entries. Please try again.";
}

export default function DailyWork() {
  const { role } = useAuth();
  const isAdmin = role === "ADMIN";

  const [searchTerm, setSearchTerm] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [taskFilter, setTaskFilter] = useState("");
  const [workDateFilter, setWorkDateFilter] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const queryVariables = useMemo(() => {
    const vars = {};
    if (isAdmin && employeeFilter) {
      vars.userId = employeeFilter;
    }
    if (isAdmin && taskFilter) {
      vars.taskId = taskFilter;
    }
    if (workDateFilter) {
      vars.workDate = new Date(`${workDateFilter}T00:00:00.000Z`).toISOString();
    }
    return vars;
  }, [isAdmin, employeeFilter, taskFilter, workDateFilter]);

  const { data, loading, error, refetch } = useQuery(DAILY_WORK_ENTRIES_QUERY, {
    variables: queryVariables,
    fetchPolicy: "cache-and-network",
  });

  const { data: usersData } = useQuery(USERS_QUERY, {
    skip: !isAdmin,
    fetchPolicy: "cache-and-network",
  });

  const { data: tasksData } = useQuery(TASKS_QUERY, {
    variables: employeeFilter ? { assignedTo: employeeFilter } : {},
    skip: !isAdmin,
    fetchPolicy: "cache-and-network",
  });

  const employees = useMemo(() => {
    const allUsers = usersData?.users || [];
    return allUsers.filter((u) => u.role === "END_USER");
  }, [usersData]);

  const tasks = useMemo(() => tasksData?.tasks || [], [tasksData]);

  const visibleEntries = useMemo(() => {
    const entries = data?.dailyWorkEntries || [];
    const query = searchTerm.trim().toLowerCase();
    if (!query) {
      return entries;
    }

    return entries.filter((entry) => {
      const descriptionMatch = entry.description
        .toLowerCase()
        .includes(query);
      if (!isAdmin) {
        return descriptionMatch;
      }
      const employeeMatch = entry.user?.name?.toLowerCase().includes(query);
      return descriptionMatch || employeeMatch;
    });
  }, [data, searchTerm, isAdmin]);

  const hasActiveFilters = Boolean(
    searchTerm.trim() || employeeFilter || taskFilter || workDateFilter
  );

  const handleClearFilters = () => {
    setSearchTerm("");
    setEmployeeFilter("");
    setTaskFilter("");
    setWorkDateFilter("");
  };

  const handleEntryCreated = (createdEntry) => {
    const dateLabel = createdEntry?.workDate
      ? formatDate(createdEntry.workDate, true)
      : "";
    setSuccessMessage(
      dateLabel
        ? `Daily work entry for ${dateLabel} has been recorded.`
        : "Daily work entry has been recorded."
    );
  };

  return (
    <>
      <section className="db-page-header">
        <div>
          <h2 className="db-page-title">
            {isAdmin ? "Daily Work Management" : "My Daily Work"}
          </h2>
          <p className="db-page-subtitle">
            {isAdmin
              ? "Monitor and manage daily work submitted by employees."
              : "Record and review your daily work activities."}
          </p>
        </div>

        <div className="db-page-actions">
          <button
            type="button"
            className="db-btn db-btn-secondary"
            onClick={() => refetch()}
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
              setSuccessMessage("");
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
            <span>Add Work Entry</span>
          </button>
        </div>
      </section>

      {successMessage && (
        <div className="db-alert-success" role="status">
          <span>{successMessage}</span>
          <button
            type="button"
            className="db-alert-dismiss"
            onClick={() => setSuccessMessage("")}
            aria-label="Dismiss success message"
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
              placeholder={
                isAdmin
                  ? "Search by employee name or description..."
                  : "Search by work description..."
              }
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label={
                isAdmin
                  ? "Search by employee name or description"
                  : "Search by work description"
              }
            />
          </div>

          <div className="db-filter-group">
            {isAdmin && (
              <>
                <select
                  className="db-select"
                  value={employeeFilter}
                  onChange={(e) => {
                    setEmployeeFilter(e.target.value);
                    setTaskFilter("");
                  }}
                  aria-label="Filter by employee"
                >
                  <option value="">All Employees</option>
                  {employees.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.name}
                    </option>
                  ))}
                </select>

                <select
                  className="db-select"
                  value={taskFilter}
                  onChange={(e) => setTaskFilter(e.target.value)}
                  aria-label="Filter by task"
                >
                  <option value="">All Tasks</option>
                  {tasks.map((task) => (
                    <option key={task.id} value={task.id}>
                      {task.title}
                    </option>
                  ))}
                </select>
              </>
            )}

            <input
              type="date"
              className="db-select"
              value={workDateFilter}
              onChange={(e) => setWorkDateFilter(e.target.value)}
              aria-label="Filter by work date"
            />

            {hasActiveFilters && (
              <button
                type="button"
                className="db-btn db-btn-secondary"
                onClick={handleClearFilters}
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {loading && !data ? (
          <div className="db-state-box">
            <div className="spinner" aria-hidden="true" />
            <span>Loading daily work entries...</span>
          </div>
        ) : error && !data ? (
          <div className="db-alert-error" role="alert">
            <div>
              <strong>Unable to load daily work entries</strong>
              <p>{getFriendlyError(error)}</p>
            </div>
            <button
              type="button"
              className="db-btn db-btn-secondary"
              onClick={() => refetch()}
            >
              Try Again
            </button>
          </div>
        ) : visibleEntries.length === 0 ? (
          <div className="db-empty-state">
            <h4>No daily work entries found</h4>
            <p>
              {hasActiveFilters
                ? "No entries matched your current search or filter criteria."
                : "No daily work entries have been recorded yet. Click Add Work Entry to log work."}
            </p>
          </div>
        ) : (
          <div className="db-table-wrap">
            <table className="db-table">
              <thead>
                <tr>
                  {isAdmin && <th>Employee</th>}
                  <th>Work Description</th>
                  <th>Related Task</th>
                  <th>Work Date</th>
                  {isAdmin && <th>Submitted By</th>}
                  <th>Created At</th>
                </tr>
              </thead>
              <tbody>
                {visibleEntries.map((entry) => (
                  <tr key={entry.id}>
                    {isAdmin && (
                      <td data-label="Employee">
                        <div className="db-table-user">
                          <div
                            className="db-avatar db-avatar--sm"
                            aria-hidden="true"
                          >
                            {getUserInitials(entry.user?.name)}
                          </div>
                          <span className="db-table-name">
                            {entry.user?.name || "—"}
                          </span>
                        </div>
                      </td>
                    )}

                    <td data-label="Work Description">
                      <WorkDescriptionPreview description={entry.description} />
                    </td>

                    <td data-label="Related Task">
                      {entry.task?.title ? (
                        <span className="db-role-pill">{entry.task.title}</span>
                      ) : (
                        <span className="db-table-muted">General Work</span>
                      )}
                    </td>

                    <td data-label="Work Date" className="db-table-muted">
                      {formatDate(entry.workDate, true)}
                    </td>

                    {isAdmin && (
                      <td data-label="Submitted By" className="db-table-muted">
                        {entry.createdBy?.name || "—"}
                      </td>
                    )}

                    <td data-label="Created At" className="db-table-muted">
                      {formatDate(entry.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <CreateDailyWorkEntryModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={handleEntryCreated}
      />
    </>
  );
}
