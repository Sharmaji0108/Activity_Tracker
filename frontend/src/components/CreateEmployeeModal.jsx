import { useEffect, useState } from "react";
import { useMutation } from "@apollo/client";
import { CREATE_EMPLOYEE_MUTATION } from "../graphql/mutations";
import { USERS_QUERY } from "../graphql/queries";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getFriendlyMutationError(error) {
  if (!error) {
    return "Unable to create employee. Please try again.";
  }

  const gqlError = error.graphQLErrors?.[0];
  if (gqlError) {
    const code = gqlError.extensions?.code;
    if (code === "UNAUTHENTICATED") {
      return "Your session has expired. Please sign in again.";
    }
    if (code === "FORBIDDEN") {
      return "You are not authorized to create employee accounts.";
    }
    if (gqlError.message) {
      return gqlError.message;
    }
  }

  if (error.networkError) {
    return "Unable to reach the server. Please check your connection and try again.";
  }

  return "Unable to create employee. Please check the form and try again.";
}

export default function CreateEmployeeModal({ isOpen, onClose, onSuccess }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState("");

  const [createEmployee, { loading }] = useMutation(CREATE_EMPLOYEE_MUTATION, {
    refetchQueries: [{ query: USERS_QUERY }],
    awaitRefetchQueries: true,
  });

  const resetForm = () => {
    setName("");
    setEmail("");
    setPassword("");
    setShowPassword(false);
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
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      errors.name = "Employee name is required.";
    } else if (trimmedName.length < 2) {
      errors.name = "Employee name must be at least 2 characters.";
    }

    if (!trimmedEmail) {
      errors.email = "Email address is required.";
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      errors.email = "Please enter a valid email address.";
    }

    if (!password) {
      errors.password = "Password is required.";
    } else if (password.length < 6) {
      errors.password = "Password must be at least 6 characters long.";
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

    try {
      const { data } = await createEmployee({
        variables: {
          input: {
            name: name.trim(),
            email: email.trim().toLowerCase(),
            password,
          },
        },
      });

      const created = data?.createEmployee;
      resetForm();
      onSuccess(created);
      onClose();
    } catch (error) {
      setSubmitError(getFriendlyMutationError(error));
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
        aria-labelledby="create-employee-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="db-modal-header">
          <div>
            <h3 id="create-employee-title">Create Employee</h3>
            <p>Add a new employee account with END_USER access.</p>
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
              <label htmlFor="employee-name" className="form-label">
                Employee Name
              </label>
              <input
                id="employee-name"
                name="name"
                type="text"
                autoComplete="name"
                placeholder="Jane Doe"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (fieldErrors.name) {
                    setFieldErrors((prev) => ({ ...prev, name: "" }));
                  }
                }}
                className={`form-input ${
                  fieldErrors.name ? "form-input--error" : ""
                }`}
                disabled={loading}
              />
              {fieldErrors.name && (
                <p className="field-error">{fieldErrors.name}</p>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="employee-email" className="form-label">
                Email Address
              </label>
              <input
                id="employee-email"
                name="email"
                type="email"
                autoComplete="off"
                placeholder="jane.doe@company.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: "" }));
                  }
                }}
                className={`form-input ${
                  fieldErrors.email ? "form-input--error" : ""
                }`}
                disabled={loading}
              />
              {fieldErrors.email && (
                <p className="field-error">{fieldErrors.email}</p>
              )}
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="employee-password" className="form-label">
                Password
              </label>
              <div className="password-input-wrapper">
                <input
                  id="employee-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Minimum 6 characters"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({ ...prev, password: "" }));
                    }
                  }}
                  className={`form-input form-input--with-toggle ${
                    fieldErrors.password ? "form-input--error" : ""
                  }`}
                  disabled={loading}
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  disabled={loading}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              {fieldErrors.password && (
                <p className="field-error">{fieldErrors.password}</p>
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
              disabled={loading}
            >
              {loading ? (
                <>
                  <span className="spinner spinner--white" aria-hidden="true" />
                  <span>Creating...</span>
                </>
              ) : (
                "Create Employee"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
