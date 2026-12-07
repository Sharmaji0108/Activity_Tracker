import { useMemo, useState } from "react";
import { useQuery } from "@apollo/client";
import CreateEmployeeModal from "../components/CreateEmployeeModal";
import { getUserInitials } from "../components/Navbar";
import { USERS_QUERY } from "../graphql/queries";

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

function getFriendlyQueryError(error) {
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
  return "Failed to load employees. Please try again.";
}

export default function Employees() {
  const [searchTerm, setSearchTerm] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const { data, loading, error, refetch } = useQuery(USERS_QUERY, {
    fetchPolicy: "cache-and-network",
  });

  const employees = useMemo(() => {
    const allUsers = data?.users || [];
    return allUsers.filter((user) => user.role === "END_USER");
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
    setSuccessMessage(`${label} has been created successfully.`);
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
            <span>Create Employee</span>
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
              <p>{getFriendlyQueryError(error)}</p>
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
              No employee accounts exist yet. Click{" "}
              <strong>Create Employee</strong> to add your first employee.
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
                  <th>Employee</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Created At</th>
                </tr>
              </thead>
              <tbody>
                {filteredEmployees.map((employee) => (
                  <tr key={employee.id}>
                    <td data-label="Employee">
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
                      <span
                        className={`db-status-badge ${
                          employee.status === "ACTIVE"
                            ? "db-status-badge--active"
                            : "db-status-badge--inactive"
                        }`}
                      >
                        {employee.status}
                      </span>
                    </td>
                    <td data-label="Created At" className="db-table-muted">
                      {formatDate(employee.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <CreateEmployeeModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={handleEmployeeCreated}
      />
    </>
  );
}
