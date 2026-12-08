import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@apollo/client";
import ConfirmDeactivateModal from "../components/ConfirmDeactivateModal";
import CreateEmployeeModal from "../components/CreateEmployeeModal";
import { getUserInitials } from "../components/Navbar";
import {
  DEACTIVATE_EMPLOYEE_MUTATION,
  REACTIVATE_EMPLOYEE_MUTATION,
} from "../graphql/mutations";
import { EMPLOYEES_QUERY } from "../graphql/queries";

const STATUS_FILTERS = [
  { label: "All Employees", value: "" },
  { label: "Active Employees", value: "ACTIVE" },
  { label: "Inactive Employees", value: "INACTIVE" },
];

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
  const [employeeToDeactivate, setEmployeeToDeactivate] = useState(null);
  const [deactivateError, setDeactivateError] = useState("");
  const [reactivatingId, setReactivatingId] = useState(null);
  const [feedback, setFeedback] = useState({ type: "", message: "" });

  const queryVariables = useMemo(
    () => (statusFilter ? { status: statusFilter } : {}),
    [statusFilter]
  );

  const { data, loading, error, refetch } = useQuery(EMPLOYEES_QUERY, {
    variables: queryVariables,
    fetchPolicy: "cache-and-network",
  });

  const [deactivateEmployee, { loading: deactivating }] = useMutation(
    DEACTIVATE_EMPLOYEE_MUTATION,
    {
      refetchQueries: ["Users", "Employees"],
      awaitRefetchQueries: true,
    }
  );

  const [reactivateEmployee] = useMutation(REACTIVATE_EMPLOYEE_MUTATION, {
    refetchQueries: ["Users", "Employees"],
    awaitRefetchQueries: true,
  });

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

  const handleConfirmDeactivate = async () => {
    if (!employeeToDeactivate) {
      return;
    }

    setDeactivateError("");

    try {
      const { data: result } = await deactivateEmployee({
        variables: { employeeId: employeeToDeactivate.id },
      });

      const deactivated = result?.deactivateEmployee;
      setEmployeeToDeactivate(null);
      setFeedback({
        type: "success",
        message: `${deactivated?.name || "Employee"} has been deactivated.`,
      });
    } catch (err) {
      setDeactivateError(
        getFriendlyError(
          err,
          "Unable to deactivate employee. Please try again."
        )
      );
    }
  };

  const handleReactivate = async (employee) => {
    setFeedback({ type: "", message: "" });
    setReactivatingId(employee.id);

    try {
      const { data: result } = await reactivateEmployee({
        variables: { employeeId: employee.id },
      });

      const reactivated = result?.reactivateEmployee;
      setFeedback({
        type: "success",
        message: `${reactivated?.name || employee.name} has been reactivated.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message: getFriendlyError(
          err,
          "Unable to reactivate employee. Please try again."
        ),
      });
    } finally {
      setReactivatingId(null);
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
        <div className="db-filter-tabs" role="tablist" aria-label="Employee status filter">
          {STATUS_FILTERS.map((filterOption) => (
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
              {filterOption.label}
            </button>
          ))}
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
                  <th>Account Status</th>
                  <th>Date Added</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.map((employee) => {
                  const isActive = employee.status === "ACTIVE";
                  const isReactivating = reactivatingId === employee.id;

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
                      <td data-label="Account Status">
                        <span
                          className={`db-status-badge ${
                            isActive
                              ? "db-status-badge--active"
                              : "db-status-badge--inactive"
                          }`}
                        >
                          {employee.status}
                        </span>
                      </td>
                      <td data-label="Date Added" className="db-table-muted">
                        {formatDate(employee.createdAt)}
                      </td>
                      <td data-label="Actions">
                        {isActive ? (
                          <button
                            type="button"
                            className="db-btn db-btn-danger-outline db-btn-sm"
                            onClick={() => {
                              setDeactivateError("");
                              setFeedback({ type: "", message: "" });
                              setEmployeeToDeactivate(employee);
                            }}
                          >
                            Remove Employee
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="db-btn db-btn-success-outline db-btn-sm"
                            onClick={() => handleReactivate(employee)}
                            disabled={isReactivating}
                          >
                            {isReactivating ? "Reactivating..." : "Reactivate"}
                          </button>
                        )}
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
        employee={employeeToDeactivate}
        loading={deactivating}
        errorMessage={deactivateError}
        onClose={() => {
          if (!deactivating) {
            setEmployeeToDeactivate(null);
            setDeactivateError("");
          }
        }}
        onConfirm={handleConfirmDeactivate}
      />
    </>
  );
}
