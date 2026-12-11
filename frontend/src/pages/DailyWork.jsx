import { useEffect, useMemo, useRef, useState } from "react";
import { useApolloClient, useMutation, useQuery } from "@apollo/client";
import { useSearchParams } from "react-router-dom";
import { Download, NotebookPen, Trash2 } from "lucide-react";
import ConfirmDeleteDailyWorkModal from "../components/ConfirmDeleteDailyWorkModal";
import CreateDailyWorkEntryModal from "../components/CreateDailyWorkEntryModal";
import EntityNotesModal from "../components/EntityNotesModal";
import UserAvatar from "../components/UserAvatar";
import WorkDescriptionPreview from "../components/WorkDescriptionPreview";
import { useAuth } from "../context/AuthContext";
import {
  DELETE_DAILY_WORK_ENTRY_MUTATION,
  MARK_DAILY_WORK_AS_SEEN_MUTATION,
} from "../graphql/mutations";
import {
  DAILY_WORK_ENTRIES_QUERY,
  DAILY_WORK_REPORT_QUERY,
  TASKS_QUERY,
  USERS_QUERY,
} from "../graphql/queries";
import { getLocalTodayKey } from "../utils/dashboardHelpers";
import { exportDailyWorkReportToExcel } from "../utils/dailyWorkExport";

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
  const networkGqlError = error.networkError?.result?.errors?.[0];
  if (networkGqlError?.message) {
    return networkGqlError.message;
  }
  if (error.networkError) {
    return "Unable to reach the server. Please check your connection and try again.";
  }
  return "Failed to load daily work entries. Please try again.";
}

function isMissingReportFieldError(error) {
  const allErrors = [
    ...(error?.graphQLErrors || []),
    ...(error?.networkError?.result?.errors || []),
  ];
  return allErrors.some((err) => {
    const msg = String(err?.message || "");
    const code = err?.extensions?.code;
    return (
      code === "GRAPHQL_VALIDATION_FAILED" ||
      msg.includes("Cannot query field \"dailyWorkReport\"") ||
      msg.includes("Cannot query field 'dailyWorkReport'") ||
      msg.includes("Unknown argument \"userId\" on field \"Query.dailyWorkReport\"")
    );
  });
}

export default function DailyWork() {
  const apolloClient = useApolloClient();
  const [searchParams] = useSearchParams();
  const highlightedEntryId = searchParams.get("entryId") || "";
  const paramWorkDate = searchParams.get("workDate");
  const highlightedRowRef = useRef(null);
  const markingSeenIdsRef = useRef(new Set());
  const { role, user } = useAuth();
  const isAdmin = role === "ADMIN";

  const [searchTerm, setSearchTerm] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [taskFilter, setTaskFilter] = useState("");
  const [workDateFilter, setWorkDateFilter] = useState(() =>
    paramWorkDate !== null
      ? paramWorkDate
      : isAdmin
      ? getLocalTodayKey()
      : ""
  );
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState(null);
  const [deleteModalError, setDeleteModalError] = useState("");
  const [notesTarget, setNotesTarget] = useState(null);
  const [exportingReport, setExportingReport] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", message: "" });

  useEffect(() => {
    if (paramWorkDate !== null) {
      setWorkDateFilter(paramWorkDate);
    }
  }, [paramWorkDate]);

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

  const [deleteDailyWorkEntry, { loading: deletingEntry }] = useMutation(
    DELETE_DAILY_WORK_ENTRY_MUTATION,
    {
      update(cache, { data: mutationData }, { variables }) {
        if (!mutationData?.deleteDailyWorkEntry || !variables?.id) {
          return;
        }
        const evictedId = cache.identify({
          __typename: "DailyWorkEntry",
          id: variables.id,
        });
        if (evictedId) {
          cache.evict({ id: evictedId });
          cache.gc();
        }
      },
      refetchQueries: ["DailyWorkEntries", "DailyWorkReport"],
      awaitRefetchQueries: true,
    }
  );

  const [markDailyWorkAsSeen] = useMutation(MARK_DAILY_WORK_AS_SEEN_MUTATION);

  const handleAdminViewEntry = (entry) => {
    if (
      !isAdmin ||
      !entry?.id ||
      entry.adminSeen ||
      markingSeenIdsRef.current.has(entry.id)
    ) {
      return;
    }

    markingSeenIdsRef.current.add(entry.id);
    markDailyWorkAsSeen({ variables: { id: entry.id } })
      .catch(() => {})
      .finally(() => {
        markingSeenIdsRef.current.delete(entry.id);
      });
  };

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

  useEffect(() => {
    if (highlightedEntryId && highlightedRowRef.current) {
      highlightedRowRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [highlightedEntryId, visibleEntries]);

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
    setFeedback({
      type: "success",
      message: dateLabel
        ? `Daily work entry for ${dateLabel} has been recorded.`
        : "Daily work entry has been recorded.",
    });
  };

  const handleDownloadReport = async () => {
    if (!isAdmin || exportingReport) {
      return;
    }

    if (!workDateFilter) {
      setFeedback({
        type: "error",
        message: "Please select a date to download the daily work report.",
      });
      return;
    }

    setFeedback({ type: "", message: "" });
    setExportingReport(true);

    try {
      const reportVariables = {
        workDate: new Date(`${workDateFilter}T00:00:00.000Z`).toISOString(),
      };
      if (employeeFilter) {
        reportVariables.userId = employeeFilter;
      }
      if (taskFilter) {
        reportVariables.taskId = taskFilter;
      }

      let entries = [];
      try {
        const { data: reportData } = await apolloClient.query({
          query: DAILY_WORK_REPORT_QUERY,
          variables: reportVariables,
          fetchPolicy: "network-only",
        });
        entries = reportData?.dailyWorkReport || [];
      } catch (reportErr) {
        if (!isMissingReportFieldError(reportErr)) {
          throw reportErr;
        }
        // Fallback to existing dailyWorkEntries query if remote server has not deployed dailyWorkReport yet
        const { data: entriesData } = await apolloClient.query({
          query: DAILY_WORK_ENTRIES_QUERY,
          variables: reportVariables,
          fetchPolicy: "network-only",
        });
        entries = entriesData?.dailyWorkEntries || [];
      }

      const result = await exportDailyWorkReportToExcel({
        entries,
        selectedDate: workDateFilter,
      });

      if (!result.exported) {
        setFeedback({
          type: "error",
          message:
            result.message || "No daily work records found for this date.",
        });
        return;
      }

      setFeedback({
        type: "success",
        message: `Downloaded ${result.filename} (${result.count} ${
          result.count === 1 ? "record" : "records"
        }).`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: getFriendlyError(err),
      });
    } finally {
      setExportingReport(false);
    }
  };

  const handleConfirmDeleteEntry = async () => {
    if (!pendingDeleteEntry || deletingEntry) {
      return;
    }

    const targetEntry = pendingDeleteEntry;
    setDeleteModalError("");
    setFeedback({ type: "", message: "" });

    try {
      const { data: result } = await deleteDailyWorkEntry({
        variables: { id: targetEntry.id },
      });

      if (!result?.deleteDailyWorkEntry) {
        setDeleteModalError(
          "Unable to delete daily work entry. Please try again."
        );
        return;
      }

      setPendingDeleteEntry(null);
      setFeedback({
        type: "success",
        message: "Daily work entry has been permanently deleted.",
      });
    } catch (err) {
      setDeleteModalError(getFriendlyError(err));
    }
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
            <span>Add Work Entry</span>
          </button>
        </div>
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
              onChange={(e) => {
                setWorkDateFilter(e.target.value);
                setFeedback({ type: "", message: "" });
              }}
              aria-label="Filter by work date"
            />

            {isAdmin && (
              <button
                type="button"
                className="db-btn db-btn-secondary"
                onClick={handleDownloadReport}
                disabled={exportingReport}
              >
                <Download size={15} strokeWidth={1.85} aria-hidden="true" />
                <span>{exportingReport ? "Exporting..." : "Download Excel"}</span>
              </button>
            )}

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
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleEntries.map((entry) => {
                  const canDeleteEntry =
                    isAdmin || entry.user?.id === user?.id;
                  const isHighlighted =
                    Boolean(highlightedEntryId) && entry.id === highlightedEntryId;

                  return (
                    <tr
                      key={entry.id}
                      ref={isHighlighted ? highlightedRowRef : null}
                      className={isHighlighted ? "db-row-highlighted" : undefined}
                    >
                      {isAdmin && (
                        <td data-label="Employee">
                          <div className="db-table-user">
                            <UserAvatar user={entry.user} size="sm" />
                            <span className="db-table-name">
                              {entry.user?.name || "—"}
                            </span>
                          </div>
                        </td>
                      )}

                      <td data-label="Work Description">
                        <WorkDescriptionPreview
                          description={entry.description}
                          seen={Boolean(entry.adminSeen)}
                          showSeenIndicator={!isAdmin}
                          onView={
                            isAdmin ? () => handleAdminViewEntry(entry) : undefined
                          }
                        />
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

                      <td data-label="Actions">
                        <div className="db-task-action-cell">
                          {canDeleteEntry && (
                            <button
                              type="button"
                              className="db-icon-btn db-icon-btn--danger"
                              title="Delete Daily Work Entry"
                              aria-label="Delete daily work entry"
                              disabled={deletingEntry}
                              onClick={() => {
                                setDeleteModalError("");
                                setFeedback({ type: "", message: "" });
                                setPendingDeleteEntry(entry);
                              }}
                            >
                              <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                            </button>
                          )}

                          <button
                            type="button"
                            className="db-icon-btn db-icon-btn--note"
                            title="Daily Work Notes"
                            aria-label="Open daily work notes"
                            disabled={deletingEntry}
                            onClick={() =>
                              setNotesTarget({
                                entityType: "DAILY_WORK",
                                id: entry.id,
                                title: entry.description,
                                status: entry.task?.status || null,
                                date: entry.workDate || null,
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

      <CreateDailyWorkEntryModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={handleEntryCreated}
      />

      <ConfirmDeleteDailyWorkModal
        entry={pendingDeleteEntry}
        isAdmin={isAdmin}
        loading={deletingEntry}
        errorMessage={deleteModalError}
        onClose={() => {
          if (!deletingEntry) {
            setPendingDeleteEntry(null);
            setDeleteModalError("");
          }
        }}
        onConfirm={handleConfirmDeleteEntry}
      />

      <EntityNotesModal
        target={notesTarget}
        onClose={() => setNotesTarget(null)}
      />
    </>
  );
}
