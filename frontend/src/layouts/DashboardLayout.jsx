import { useCallback, useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import FloatingNotes from "../components/FloatingNotes";
import Navbar from "../components/Navbar";
import Sidebar from "../components/Sidebar";
import { useActivitySubscription } from "../hooks/useActivitySubscription";

export default function DashboardLayout({ routeTitles, defaultTitle }) {
  const location = useLocation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [floatingClearance, setFloatingClearance] = useState({
    paddingBottom: 0,
    paddingRight: 0,
  });

  const handleClearanceChange = useCallback((nextClearance) => {
    setFloatingClearance((prev) =>
      prev.paddingBottom === nextClearance.paddingBottom &&
      prev.paddingRight === nextClearance.paddingRight
        ? prev
        : nextClearance
    );
  }, []);

  const { connectionStatus, lastEvent, clearLastEvent } =
    useActivitySubscription();

  useEffect(() => {
    if (!lastEvent) {
      return undefined;
    }
    const timer = setTimeout(() => {
      clearLastEvent();
    }, 6000);
    return () => clearTimeout(timer);
  }, [lastEvent, clearLastEvent]);

  const pageTitle =
    routeTitles[location.pathname] ||
    (location.pathname.startsWith("/admin/tasks/") ||
    location.pathname.startsWith("/employee/tasks/")
      ? "Task Details"
      : defaultTitle);

  const mainContentStyle =
    floatingClearance.paddingBottom > 0 || floatingClearance.paddingRight > 0
      ? {
          paddingBottom:
            floatingClearance.paddingBottom > 0
              ? `${floatingClearance.paddingBottom}px`
              : undefined,
          paddingRight:
            floatingClearance.paddingRight > 0
              ? `${floatingClearance.paddingRight}px`
              : undefined,
        }
      : undefined;

  return (
    <div
      className={`dashboard-shell ${
        sidebarCollapsed ? "dashboard-shell--collapsed" : ""
      }`}
    >
      <Sidebar
        collapsed={sidebarCollapsed}
        mobileOpen={mobileSidebarOpen}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <div className="dashboard-main">
        <Navbar
          title={pageTitle}
          connectionStatus={connectionStatus}
          onToggleMobileSidebar={() => setMobileSidebarOpen((prev) => !prev)}
        />

        <main className="dashboard-content" style={mainContentStyle}>
          {lastEvent && (
            <div className="db-live-banner" role="status">
              <div className="db-live-banner-text">
                <span className="db-live-dot db-live-dot--active" />
                <span>{lastEvent.message}</span>
              </div>
              <button
                type="button"
                className="db-alert-dismiss"
                onClick={clearLastEvent}
                aria-label="Dismiss live update"
              >
                ✕
              </button>
            </div>
          )}

          <Outlet />
        </main>
      </div>

      <FloatingNotes
        sidebarCollapsed={sidebarCollapsed}
        onClearanceChange={handleClearanceChange}
      />
    </div>
  );
}
