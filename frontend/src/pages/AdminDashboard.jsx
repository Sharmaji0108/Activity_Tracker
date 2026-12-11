import { useMemo } from "react";
import { useQuery } from "@apollo/client";
import {
  DailyWorkSummarySection,
  SummaryStatCard,
} from "../components/DashboardWidgets";
import { useAuth } from "../context/AuthContext";
import {
  ADMIN_DAILY_SUMMARY_QUERY,
  TASKS_QUERY,
  USERS_QUERY,
} from "../graphql/queries";
import {
  computeAdminStats,
  formatCurrentDate,
  getFriendlyDashboardError,
  getLocalTodayKey,
} from "../utils/dashboardHelpers";

const CARD_ICONS = {
  employees: (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
  totalTasks: (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </svg>
  ),
  pending: (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  ),
  completed: (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  ),
};

export default function AdminDashboard() {
  const { user } = useAuth();
  const todayDateKey = getLocalTodayKey();
  const browserTimeZone =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : "UTC";

  const {
    data: usersData,
    loading: usersLoading,
    error: usersError,
    refetch: refetchUsers,
  } = useQuery(USERS_QUERY, { fetchPolicy: "cache-and-network" });

  const {
    data: tasksData,
    loading: tasksLoading,
    error: tasksError,
    refetch: refetchTasks,
  } = useQuery(TASKS_QUERY, { fetchPolicy: "cache-and-network" });

  const {
    data: dailySummaryData,
    loading: dailySummaryLoading,
    error: dailySummaryError,
    refetch: refetchDailySummary,
  } = useQuery(ADMIN_DAILY_SUMMARY_QUERY, {
    variables: {
      date: todayDateKey,
      timeZone: browserTimeZone,
    },
    fetchPolicy: "cache-and-network",
  });

  const users = usersData?.users || [];
  const tasks = tasksData?.tasks || [];
  const dailySummary = dailySummaryData?.adminDailySummary || null;

  const stats = useMemo(
    () => computeAdminStats(users, tasks, []),
    [users, tasks]
  );

  const isUsersPending = usersLoading && !usersData;
  const isTasksPending = tasksLoading && !tasksData;
  const isDailySummaryPending = dailySummaryLoading && !dailySummaryData;

  const isRefreshing = usersLoading || tasksLoading || dailySummaryLoading;
  const errorMessage = getFriendlyDashboardError([
    usersError,
    tasksError,
    dailySummaryError,
  ]);

  const handleRefreshAll = () => {
    refetchUsers();
    refetchTasks();
    refetchDailySummary({
      date: getLocalTodayKey(),
      timeZone: browserTimeZone,
    });
  };

  return (
    <>
      <section className="db-welcome-card">
        <div>
          <h2 className="db-welcome-title">Welcome, {user?.name}</h2>
          <p className="db-welcome-desc">
            Manage employees, monitor tasks, and track daily work activities.
          </p>
        </div>

        <div className="db-welcome-meta">
          <div className="db-welcome-actions">
            <span className="db-date-pill">{formatCurrentDate()}</span>
            <button
              type="button"
              className="db-btn db-btn-secondary"
              onClick={handleRefreshAll}
              disabled={isRefreshing}
            >
              {isRefreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>
          <span className="db-account-line">
            {user?.email} &middot; {user?.role}
          </span>
        </div>
      </section>

      {errorMessage && (
        <div className="db-alert-error db-alert-banner" role="alert">
          <div>
            <strong>Unable to load all dashboard data</strong>
            <p>{errorMessage}</p>
          </div>
          <button
            type="button"
            className="db-btn db-btn-secondary"
            onClick={handleRefreshAll}
          >
            Try Again
          </button>
        </div>
      )}

      <section
        className="db-stats-grid db-stats-grid--compact"
        aria-label="Admin summary metrics"
      >
        <SummaryStatCard
          title="Total Employees"
          value={stats.totalEmployees}
          loading={isUsersPending}
          hasError={Boolean(usersError && !usersData)}
          icon={CARD_ICONS.employees}
        />
        <SummaryStatCard
          title="Total Tasks"
          value={stats.totalTasks}
          loading={isTasksPending}
          hasError={Boolean(tasksError && !tasksData)}
          icon={CARD_ICONS.totalTasks}
        />
        <SummaryStatCard
          title="Pending Tasks"
          value={stats.pendingTasks}
          loading={isTasksPending}
          hasError={Boolean(tasksError && !tasksData)}
          icon={CARD_ICONS.pending}
        />
        <SummaryStatCard
          title="Completed Tasks"
          value={stats.completedTasks}
          loading={isTasksPending}
          hasError={Boolean(tasksError && !tasksData)}
          icon={CARD_ICONS.completed}
        />
      </section>

      <DailyWorkSummarySection
        firstCard={{
          label: "Today's Tasks Submitted",
          sub: "Tasks submitted on the current date",
          value: dailySummary?.todayTasksSubmitted ?? 0,
          loading: isDailySummaryPending,
          hasError: Boolean(dailySummaryError && !dailySummaryData),
        }}
        secondCard={{
          label: "Today's Daily Work Submitted",
          sub: "Entries with work date set to today",
          value: dailySummary?.todayDailyWorkSubmitted ?? 0,
          loading: isDailySummaryPending,
          hasError: Boolean(dailySummaryError && !dailySummaryData),
        }}
      />
    </>
  );
}
