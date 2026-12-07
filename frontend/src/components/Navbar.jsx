import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export function getUserInitials(name) {
  if (!name || typeof name !== "string") {
    return "U";
  }
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function Navbar({
  title,
  connectionStatus = "idle",
  onToggleMobileSidebar,
}) {
  const { user, role, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <header className="db-navbar">
      <div className="db-navbar-left">
        <button
          type="button"
          className="db-mobile-menu-btn"
          onClick={onToggleMobileSidebar}
          aria-label="Open navigation menu"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
        </button>

        <span className="db-navbar-brand">Activity Tracker</span>
        <span className="db-navbar-sep" aria-hidden="true">
          /
        </span>
        <h1 className="db-navbar-title">{title}</h1>
      </div>

      <div className="db-navbar-right">
        {connectionStatus !== "idle" && (
          <span
            className={`db-live-pill db-live-pill--${connectionStatus}`}
            title={`Live updates: ${connectionStatus}`}
          >
            <span className="db-live-dot" aria-hidden="true" />
            <span>
              {connectionStatus === "connected"
                ? "Live"
                : connectionStatus === "reconnecting"
                ? "Reconnecting"
                : connectionStatus === "connecting"
                ? "Connecting"
                : "Offline"}
            </span>
          </span>
        )}

        <div className="db-user-chip">
          <div className="db-avatar" aria-hidden="true">
            {getUserInitials(user?.name)}
          </div>
          <div className="db-user-info">
            <span className="db-user-name">{user?.name}</span>
            <span className="db-user-role">{role}</span>
          </div>
        </div>

        <button
          type="button"
          className="db-logout-btn"
          onClick={handleLogout}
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
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
          <span>Logout</span>
        </button>
      </div>
    </header>
  );
}
