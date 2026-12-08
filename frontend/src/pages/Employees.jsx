import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@apollo/client";
import ConfirmDeactivateModal from "../components/ConfirmDeactivateModal";
import ConfirmDeleteEmployeeModal from "../components/ConfirmDeleteEmployeeModal";
import CreateEmployeeModal from "../components/CreateEmployeeModal";
import { getUserInitials } from "../components/Navbar";
import {
  DELETE_EMPLOYEE_MUTATION,
  SET_EMPLOYEE_STATUS_MUTATION,
} from "../graphql/mutations";
import { EMPLOYEES_QUERY } from "../graphql/queries";

const STATUS_FILTERS = [
  { label: "All Employees", value: "" },
  { label: "Active Employees", value: "ACTIVE" },
  { label: "Inactive Employees", value: "INACTIVE" },
];

const EMPLOYEE_STATUS_OPTIONS = ["ACTIVE", "INACTIVE"];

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

export default function Employees() {
  const [statusFilter, setStatusFilter] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [pendingStatusChange, setPendingStatusChange] = useState(null);
  const [statusModalError, setStatusModalError] = useState("");
  const [pendingDeleteEmployee, setPendingDeleteEmployee] = useState(null);
  const [deleteModalError, setDeleteModalError] = useState("");
  const [updatingEmployeeId, setUpdatingEmployeeId] = useState(null);
  const [deletingEmployeeId, setDeletingEmployeeId] = useState(null);
  const [feedback, setFeedback] = useState({ type: "", message: "" });

  const queryVariables = useMemo(
    () => (statusFilter ? { status: statusFilter } : {}),
    [statusFilter]
  );

  // Unfiltered query keeps All / Active / Inactive counts accurate across filter switches and mutations.
  const { data: allEmployeesData, refetch: refetchAllEmployees } = useQuery(
    EMPLOYEES_QUERY,
    {
      fetchPolicy: "cache-and-network",
    }
  );

  const { data, loading, error, refetch } = useQuery(EMPLOYEES_QUERY, {
    variables: queryVariables,
    fetchPolicy: "cache-and-network",
  });

  const [setEmployeeStatus, { loading: updatingStatus }] = useMutation(
    SET_EMPLOYEE_STATUS_MUTATION,
    {
      refetchQueries: ["Users", "Employees"],
      awaitRefetchQueries: true,
    }
  );

  const [deleteEmployee, { loading: deletingEmployee }] = useMutation(
    DELETE_EMPLOYEE_MUTATION,
    {
      update(cache, { data: mutationData }, { variables }) {
        if (!mutationData?.deleteEmployee || !variables?.employeeId) {
          return;
        }
        const evictedId = cache.identify({
          __typename: "User",
          id: variables.employeeId,
        });
        if (evictedId) {
          cache.evict({ id: evictedId });
          cache.gc();
        }
      },
      refetchQueries: ["Users", "Employees", "Tasks", "DailyWorkEntries"],
      awaitRefetchQueries: true,
    }
  );

  const employeeCounts = useMemo(() => {
    const allList = (allEmployeesData?.employees || []).filter(
      (user) => user.role === "END_USER"
    );
    return {
      all: allList.length,
      ACTIVE: allList.filter((u) => u.status === "ACTIVE").length,
      INACTIVE: allList.filter((u) => u.status === "INACTIVE").length,
    };
  }, [allEmployeesData]);

  const employees = useMemo(() => {
    const list = data?.employees || [];
    return list.filter((user) => user.role === "END_USER");
  }, [data]);

  const filteredEmployees = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) {
      return employees;
    }

    return employees.filter(
      (employee) =>
        employee.name.toLowerCase().includes(query) ||
        employee.email.toLowerCase().includes(query)
    );
  }, [employees, searchTerm]);

  const handleEmployeeCreated = (createdEmployee) => {
    const label = createdEmployee?.name
      ? `${createdEmployee.name} (${createdEmployee.email})`
      : "New employee";
    setFeedback({
      type: "success",
      message: `${label} has been created successfully.`,
    });
  };

  const handleDropdownChange = (employee, newStatus) => {
    if (
      updatingStatus ||
      deletingEmployee ||
      updatingEmployeeId === employee.id ||
      deletingEmployeeId === employee.id ||
      newStatus === employee.status
    ) {
      return;
    }

    setStatusModalError("");
    setFeedback({ type: "", message: "" });
    setPendingStatusChange({ employee, newStatus });
  };

  const handleOpenDeleteModal = (employee) => {
    if (
      updatingStatus ||
      deletingEmployee ||
      updatingEmployeeId === employee.id ||
      deletingEmployeeId === employee.id
    ) {
      return;
    }

    setDeleteModalError("");
    setFeedback({ type: "", message: "" });
    setPendingDeleteEmployee(employee);
  };

  const handleConfirmDeleteEmployee = async () => {
    if (!pendingDeleteEmployee || deletingEmployee || updatingStatus) {
      return;
    }

    const targetEmployee = pendingDeleteEmployee;
    setDeleteModalError("");
    setDeletingEmployeeId(targetEmployee.id);

    try {
      const { data: result } = await deleteEmployee({
        variables: {
          employeeId: targetEmployee.id,
        },
      });

      if (!result?.deleteEmployee) {
        setDeleteModalError(
          "Unable to permanently delete this employee. Please try again."
        );
        return;
      }

      setPendingDeleteEmployee(null);
      setFeedback({
        type: "success",
        message: `${targetEmployee.name} (${targetEmployee.email}) has been permanently deleted.`,
      });
    } catch (err) {
      setDeleteModalError(
        getFriendlyError(
          err,
          "Unable to permanently delete this employee. Please try again."
        )
      );
    } finally {
      setDeletingEmployeeId(null);
    }
  };

  const handleConfirmStatusChange = async () => {
    if (!pendingStatusChange || updatingStatus) {
      return;
    }

    const { employee, newStatus } = pendingStatusChange;
    setStatusModalError("");
    setUpdatingEmployeeId(employee.id);

    try {
      const { data: result } = await setEmployeeStatus({
        variables: {
          employeeId: employee.id,
          status: newStatus,
        },
      });

      const updated = result?.setEmployeeStatus;
      const updatedName = updated?.name || employee.name;
      const updatedStatus = updated?.status || newStatus;

      setPendingStatusChange(null);
      setFeedback({
        type: "success",
        message: `${updatedName}'s account status has been updated to ${updatedStatus}.`,
      });
    } catch (err) {
      setStatusModalError(
        getFriendlyError(
          err,
          "Unable to update employee status. Please try again."
        )
      );
    } finally {
      setUpdatingEmployeeId(null);
    }
  };

  return (
    <>
      <section className="db-page-header">
        <div>
          <h2 className="db-page-title">Employee Management</h2>
          <p className="db-page-subtitle">
            Manage and view employee accounts.
          </p>
        </div>

        <div className="db-page-actions">
          <button
            type="button"
            className="db-btn db-btn-secondary"
            onClick={() => {
              refetch();
              refetchAllEmployees();
            }}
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
              setIsCreateModalOpen(true);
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
            <span>Create Employee</span>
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
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      )}

      <section className="db-section-card">
        <div
          className="db-filter-tabs"
          role="tablist"
          aria-label="Employee status filter"
        >
          {STATUS_FILTERS.map((filterOption) => {
            const count = filterOption.value
              ? employeeCounts[filterOption.value]
              : employeeCounts.all;

            return (
              <button
                key={filterOption.label}
                type="button"
                role="tab"
                aria-selected={statusFilter === filterOption.value}
                className={`db-filter-tab ${
                  statusFilter === filterOption.value
                    ? "db-filter-tab--active"
                    : ""
                }`}
                onClick={() => setStatusFilter(filterOption.value)}
              >
                <span>{filterOption.label}</span>
                <span className="db-filter-tab-count">{count}</span>
              </button>
            );
          })}
        </div>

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
              placeholder="Search employees by name or email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label="Search employees by name or email"
            />
          </div>

          <span className="db-section-badge">
            {filteredEmployees.length} of {employees.length} employees
          </span>
        </div>

        {loading && !data ? (
          <div className="db-state-box">
            <div className="spinner" aria-hidden="true" />
            <span>Loading employees...</span>
          </div>
        ) : error && !data ? (
          <div className="db-alert-error" role="alert">
            <div>
              <strong>Unable to load employees</strong>
              <p>
                {getFriendlyError(
                  error,
                  "Failed to load employees. Please try again."
                )}
              </p>
            </div>
            <button
              type="button"
              className="db-btn db-btn-secondary"
              onClick={() => refetch()}
            >
              Try Again
            </button>
          </div>
        ) : employees.length === 0 ? (
          <div className="db-empty-state">
            <h4>No employees found</h4>
            <p>
              {statusFilter === "INACTIVE"
                ? "There are currently no inactive employee accounts."
                : statusFilter === "ACTIVE"
                ? "There are currently no active employee accounts."
                : "No employee accounts exist yet. Click Create Employee to add your first employee."}
            </p>
          </div>
        ) : filteredEmployees.length === 0 ? (
          <div className="db-empty-state">
            <h4>No matching employees</h4>
            <p>
              No employees matched &ldquo;{searchTerm.trim()}&rdquo;. Try a
              different name or email address.
            </p>
          </div>
        ) : (
          <div className="db-table-wrap">
            <table className="db-table">
              <thead>
                <tr>
                  <th>Employee Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Created At</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.map((employee) => {
                  const isActive = employee.status === "ACTIVE";
                  const isRowUpdating = updatingEmployeeId === employee.id;
                  const isRowDeleting = deletingEmployeeId === employee.id;
                  const isRowBusy =
                    updatingStatus ||
                    deletingEmployee ||
                    isRowUpdating ||
                    isRowDeleting;

                  return (
                    <tr key={employee.id}>
                      <td data-label="Employee Name">
                        <div className="db-table-user">
                          <div
                            className="db-avatar db-avatar--sm"
                            aria-hidden="true"
                          >
                            {getUserInitials(employee.name)}
                          </div>
                          <span className="db-table-name">{employee.name}</span>
                        </div>
                      </td>
                      <td data-label="Email" className="db-table-muted">
                        {employee.email}
                      </td>
                      <td data-label="Role">
                        <span className="db-role-pill">{employee.role}</span>
                      </td>
                      <td data-label="Status">
                        <select
                          className={`db-status-dropdown ${
                            isActive
                              ? "db-status-dropdown--active"
                              : "db-status-dropdown--inactive"
                          }`}
                          value={employee.status}
                          disabled={isRowBusy}
                          onChange={(e) =>
                            handleDropdownChange(employee, e.target.value)
                          }
                          aria-label={`Account status for ${employee.name}`}
                        >
                          {EMPLOYEE_STATUS_OPTIONS.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td data-label="Created At" className="db-table-muted">
                        {formatDate(employee.createdAt)}
                      </td>
                      <td data-label="Actions">
                        <button
                          type="button"
                          className="db-icon-btn db-icon-btn--danger"
                          title="Permanently Remove Employee"
                          aria-label={`Permanently Remove Employee (${employee.name})`}
                          disabled={isRowBusy}
                          onClick={() => handleOpenDeleteModal(employee)}
                        >
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                            <path d="M10 11v6" />
                            <path d="M14 11v6" />
                            <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                          </svg>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <CreateEmployeeModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSuccess={handleEmployeeCreated}
      />

      <ConfirmDeactivateModal
        pendingChange={pendingStatusChange}
        loading={updatingStatus}
        errorMessage={statusModalError}
        onClose={() => {
          if (!updatingStatus) {
            setPendingStatusChange(null);
            setStatusModalError("");
          }
        }}
        onConfirm={handleConfirmStatusChange}
      />

      <ConfirmDeleteEmployeeModal
        employee={pendingDeleteEmployee}
        loading={deletingEmployee}
        errorMessage={deleteModalError}
        onClose={() => {
          if (!deletingEmployee) {
            setPendingDeleteEmployee(null);
            setDeleteModalError("");
          }
        }}
        onConfirm={handleConfirmDeleteEmployee}
      />
    </>
  );
}
