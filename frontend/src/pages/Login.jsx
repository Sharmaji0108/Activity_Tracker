import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useMutation } from "@apollo/client";
import { LOGIN_MUTATION } from "../graphql/mutations";
import { getDashboardPathForRole, useAuth } from "../context/AuthContext";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getFriendlyAuthError(error) {
  if (!error) {
    return "Unable to sign in. Please try again.";
  }

  const gqlError = error.graphQLErrors?.[0];
  if (gqlError?.message) {
    return gqlError.message;
  }

  if (error.networkError) {
    return "Unable to reach the server. Please check your connection and try again.";
  }

  return "Unable to sign in. Please check your credentials and try again.";
}

export default function Login() {
  const {
    isAuthenticated,
    role,
    login,
    sessionNotice,
    clearSessionNotice,
  } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");

  const [executeLogin, { loading }] = useMutation(LOGIN_MUTATION);

  useEffect(() => {
    if (sessionNotice) {
      setFormError(sessionNotice);
      clearSessionNotice();
    }
  }, [sessionNotice, clearSessionNotice]);

  if (isAuthenticated) {
    return <Navigate to={getDashboardPathForRole(role)} replace />;
  }

  const validateForm = () => {
    const errors = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      errors.email = "Email address is required.";
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      errors.email = "Please enter a valid email address.";
    }

    if (!password.trim()) {
      errors.password = "Password is required.";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError("");

    if (!validateForm()) {
      return;
    }

    try {
      const { data } = await executeLogin({
        variables: {
          email: email.trim(),
          password,
        },
      });

      const payload = data?.login;
      if (!payload?.token || !payload?.user) {
        setFormError("Authentication failed. Unexpected response from server.");
        return;
      }

      if (payload.user.status !== "ACTIVE") {
        setFormError(
          "Your account is inactive. Please contact an administrator."
        );
        return;
      }

      login(payload.token, payload.user);
      navigate(getDashboardPathForRole(payload.user.role), {
        replace: true,
      });
    } catch (error) {
      setFormError(getFriendlyAuthError(error));
    }
  };

  return (
    <main className="login-page">
      <section className="login-card" aria-label="Sign in">
        <div className="login-brand">
          <div className="login-brand-icon">AT</div>
          <div>
            <h1>Activity Tracker</h1>
            <p>Company Activity &amp; Work Portal</p>
          </div>
        </div>

        <p className="login-subtitle">
          Sign in with your organization credentials to access your dashboard.
        </p>

        {formError && (
          <div className="alert-error" role="alert">
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="email" className="form-label">
              Email Address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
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

          <div className="form-group">
            <label htmlFor="password" className="form-label">
              Password
            </label>
            <div className="password-input-wrapper">
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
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

          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? (
              <>
                <span className="spinner spinner--white" aria-hidden="true" />
                <span>Signing in...</span>
              </>
            ) : (
              "Login"
            )}
          </button>
        </form>

        <p className="login-footer-note">
          Employee accounts are provisioned by your system administrator.
        </p>
      </section>
    </main>
  );
}
