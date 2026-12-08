import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const ICONS = {
  dashboard: (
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
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
    </svg>
  ),
  employees: (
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
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
  tasks: (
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
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </svg>
  ),
  dailyWork: (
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
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  ),
  profile: (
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
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  ),
  notes: (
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
      <path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3z" />
      <polyline points="14 3 14 9 21 9" />
      <line x1="8" y1="13" x2="16" y2="13" />
      <line x1="8" y1="17" x2="13" y2="17" />
    </svg>
  ),
  logout: (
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
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  ),
};

const MENU_BY_ROLE = {
  ADMIN: [
    { label: "Dashboard", to: "/admin/dashboard", icon: "dashboard" },
    { label: "Employees", to: "/admin/employees", icon: "employees" },
    { label: "Tasks", to: "/admin/tasks", icon: "tasks" },
    { label: "Daily Work", to: "/admin/daily-work", icon: "dailyWork" },
    { label: "Profile", to: "/admin/profile", icon: "profile" },
    { label: "Notes", to: "/admin/notes", icon: "notes" },
  ],
  END_USER: [
    { label: "Dashboard", to: "/employee/dashboard", icon: "dashboard" },
    { label: "My Tasks", to: "/employee/tasks", icon: "tasks" },
    { label: "My Daily Work", to: "/employee/daily-work", icon: "dailyWork" },
    { label: "Profile", to: "/employee/profile", icon: "profile" },
    { label: "Notes", to: "/employee/notes", icon: "notes" },
  ],
};

export default function Sidebar({
  collapsed,
  mobileOpen,
  onToggleCollapse,
  onCloseMobile,
}) {
  const { role, logout } = useAuth();
  const navigate = useNavigate();

  const navItems = MENU_BY_ROLE[role] || [];

  const handleLogout = () => {
    onCloseMobile();
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <>
      <div
        className={`db-sidebar-backdrop ${
          mobileOpen ? "db-sidebar-backdrop--visible" : ""
        }`}
        onClick={onCloseMobile}
        aria-hidden="true"
      />

      <aside
        className={`db-sidebar ${
          mobileOpen ? "db-sidebar--mobile-open" : ""
        }`}
        aria-label="Primary sidebar"
      >
        <div className="db-sidebar-header">
          <div className="db-brand">
            <div className="db-brand-mark">AT</div>
            <span className="db-brand-text">Activity Tracker</span>
          </div>

          <button
            type="button"
            className="db-collapse-btn"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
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
              {collapsed ? (
                <polyline points="9 18 15 12 9 6" />
              ) : (
                <polyline points="15 18 9 12 15 6" />
              )}
            </svg>
          </button>
        </div>

        <div className="db-sidebar-label">
          {role === "ADMIN" ? "Admin Console" : "Employee Portal"}
        </div>

        <nav className="db-sidebar-nav" aria-label="Dashboard navigation">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onCloseMobile}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                `db-nav-item ${isActive ? "db-nav-item--active" : ""}`
              }
            >
              <span className="db-nav-icon">{ICONS[item.icon]}</span>
              <span className="db-nav-text">{item.label}</span>
            </NavLink>
          ))}

          <button
            type="button"
            className="db-nav-item db-nav-item--logout"
            onClick={handleLogout}
            title={collapsed ? "Logout" : undefined}
          >
            <span className="db-nav-icon">{ICONS.logout}</span>
            <span className="db-nav-text">Logout</span>
          </button>
        </nav>
      </aside>
    </>
  );
}
