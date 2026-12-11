export function formatCurrentDate() {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date());
}

export function formatShortDate(dateValue, useUtc = false) {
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

export function getLocalTodayKey(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isWorkDateToday(workDateValue, now = new Date()) {
  if (!workDateValue) {
    return false;
  }
  const parsed = new Date(workDateValue);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }

  const utcYear = parsed.getUTCFullYear();
  const utcMonth = String(parsed.getUTCMonth() + 1).padStart(2, "0");
  const utcDay = String(parsed.getUTCDate()).padStart(2, "0");
  const workDateKey = `${utcYear}-${utcMonth}-${utcDay}`;

  return workDateKey === getLocalTodayKey(now);
}

export function isCreatedDateToday(createdAtValue, now = new Date()) {
  if (!createdAtValue) {
    return false;
  }
  const parsed = new Date(createdAtValue);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }

  const localKey = `${parsed.getFullYear()}-${String(
    parsed.getMonth() + 1
  ).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`;

  return localKey === getLocalTodayKey(now);
}

export function computeAdminStats(users = [], tasks = [], entries = [], now = new Date()) {
  const activeEmployees = users.filter(
    (u) => u.role === "END_USER" && u.status === "ACTIVE"
  ).length;

  return {
    totalEmployees: activeEmployees,
    totalTasks: tasks.length,
    pendingTasks: tasks.filter((t) => t.status === "PENDING").length,
    completedTasks: tasks.filter((t) => t.status === "COMPLETED").length,
    todayTasksSubmitted: tasks.filter((t) => isCreatedDateToday(t.createdAt, now)).length,
    totalWorkEntries: entries.length,
    todayWorkEntries: entries.filter((e) => isWorkDateToday(e.workDate, now)).length,
  };
}

export function computeEmployeeStats(tasks = [], entries = [], now = new Date()) {
  return {
    totalTasks: tasks.length,
    pendingTasks: tasks.filter((t) => t.status === "PENDING").length,
    inProgressTasks: tasks.filter((t) => t.status === "IN_PROGRESS").length,
    completedTasks: tasks.filter((t) => t.status === "COMPLETED").length,
    totalWorkEntries: entries.length,
    todayWorkEntries: entries.filter((e) => isWorkDateToday(e.workDate, now)).length,
  };
}

export function buildRecentActivity({ tasks = [], entries = [], limit = 8 }) {
  const taskItems = tasks.map((task) => ({
    id: `task-${task.id}`,
    kind: "TASK",
    title: task.title,
    description: task.description,
    employeeName: task.assignedTo?.name || "—",
    actorName: task.createdBy?.name || "—",
    status: task.status,
    priority: task.priority,
    createdAt: task.createdAt,
  }));

  const entryItems = entries.map((entry) => ({
    id: `entry-${entry.id}`,
    kind: "DAILY_WORK",
    title: "Daily Work Entry",
    description: entry.description,
    employeeName: entry.user?.name || "—",
    actorName: entry.createdBy?.name || "—",
    workDate: entry.workDate,
    createdAt: entry.createdAt,
  }));

  return [...taskItems, ...entryItems]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, limit);
}

export function getFriendlyDashboardError(errors = []) {
  const firstError = errors.find(Boolean);
  if (!firstError) {
    return "";
  }
  const gqlMsg = firstError.graphQLErrors?.[0]?.message;
  if (gqlMsg) {
    return gqlMsg;
  }
  if (firstError.networkError) {
    return "Unable to reach the server. Please check your connection and try again.";
  }
  return "Unable to load dashboard statistics. Please try again.";
}
