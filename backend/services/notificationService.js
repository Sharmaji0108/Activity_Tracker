const User = require("../models/User");
const { isValidEmailAddress, sendEmail } = require("./emailService");

const DEDUP_TTL_MS = 60 * 1000;
const recentDispatchKeys = new Map();

function escapeHtml(value) {
  if (value === null || value === undefined) {
    return "";
  }
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatReadableDateTime(dateValue, dateOnly = false) {
  if (!dateValue) {
    return "Not specified";
  }
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) {
    return "Not specified";
  }

  const options = dateOnly
    ? { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }
    : {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      };

  return new Intl.DateTimeFormat("en-US", options).format(date);
}

function getPrimaryFrontendUrl() {
  const raw = (process.env.FRONTEND_URL || "").trim();
  if (!raw) {
    return "";
  }

  const candidates = raw
    .split(",")
    .map((item) => item.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  for (const url of candidates) {
    if (/^https?:\/\//i.test(url)) {
      return url;
    }
  }
  return "";
}

function buildAppLink(pathSuffix) {
  const baseUrl = getPrimaryFrontendUrl();
  if (!baseUrl) {
    return "";
  }
  const normalizedPath = pathSuffix.startsWith("/") ? pathSuffix : `/${pathSuffix}`;
  return `${baseUrl}${normalizedPath}`;
}

function claimNotificationKey(key) {
  const now = Date.now();
  for (const [existingKey, expiresAt] of recentDispatchKeys.entries()) {
    if (expiresAt <= now) {
      recentDispatchKeys.delete(existingKey);
    }
  }

  const existingExpiry = recentDispatchKeys.get(key);
  if (existingExpiry && existingExpiry > now) {
    return false;
  }

  recentDispatchKeys.set(key, now + DEDUP_TTL_MS);
  return true;
}

function clearNotificationDedupForTesting() {
  recentDispatchKeys.clear();
}

function renderEmailLayout({
  badgeText,
  badgeColor,
  heading,
  intro,
  rows,
  ctaLabel,
  ctaUrl,
  footerContext,
}) {
  const safeRowsHtml = rows
    .filter((row) => row && row.value !== undefined && row.value !== null && row.value !== "")
    .map(
      (row) => `
        <tr>
          <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;font-weight:600;color:#475569;width:36%;vertical-align:top;">
            ${escapeHtml(row.label)}
          </td>
          <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13.5px;color:#0f172a;line-height:1.5;word-break:break-word;">
            ${escapeHtml(row.value).replace(/\n/g, "<br/>")}
          </td>
        </tr>`
    )
    .join("");

  const ctaHtml = ctaUrl
    ? `
      <div style="margin-top:24px;">
        <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:11px 20px;background-color:#0f172a;color:#ffffff;text-decoration:none;border-radius:8px;font-size:13.5px;font-weight:600;">
          ${escapeHtml(ctaLabel || "Open Activity Tracker")}
        </a>
      </div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:24px 12px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <div style="max-width:600px;margin:0 auto;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(15,23,42,0.05);">
    <div style="background-color:#0f172a;padding:18px 24px;color:#ffffff;">
      <div style="font-size:16px;font-weight:700;letter-spacing:-0.01em;">Activity Tracker</div>
      <div style="font-size:12px;color:#cbd5e1;margin-top:2px;">Team Productivity &amp; Work Updates</div>
    </div>

    <div style="padding:24px;">
      <span style="display:inline-block;padding:4px 10px;border-radius:999px;font-size:11.5px;font-weight:700;background-color:${badgeColor.bg};color:${badgeColor.text};letter-spacing:0.02em;">
        ${escapeHtml(badgeText)}
      </span>

      <h1 style="margin:12px 0 8px;font-size:20px;font-weight:700;color:#0f172a;line-height:1.3;">
        ${escapeHtml(heading)}
      </h1>

      <p style="margin:0 0 18px;font-size:14px;color:#475569;line-height:1.55;">
        ${escapeHtml(intro)}
      </p>

      <table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px;background-color:#f8fafc;">
        ${safeRowsHtml}
      </table>

      ${ctaHtml}
    </div>

    <div style="padding:14px 24px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;line-height:1.5;">
      ${escapeHtml(footerContext)}
    </div>
  </div>
</body>
</html>`;
}

async function getActiveAdminEmails(excludeEmail = "") {
  const admins = await User.find({
    role: "ADMIN",
    status: "ACTIVE",
  })
    .select("email")
    .lean();

  const excludedNormalized =
    typeof excludeEmail === "string" ? excludeEmail.trim().toLowerCase() : "";

  return admins
    .map((admin) => admin?.email)
    .filter(
      (email) =>
        isValidEmailAddress(email) &&
        (!excludedNormalized || email.trim().toLowerCase() !== excludedNormalized)
    );
}

function scheduleNonBlockingNotification(label, taskFn) {
  setImmediate(() => {
    Promise.resolve()
      .then(taskFn)
      .catch((error) => {
        console.error(`[NotificationService] ${label} failed:`, error?.message || error);
      });
  });
}

/**
 * Rule A (Admin -> Employee): Sends an assignment email to the active END_USER assignee.
 */
async function sendTaskAssignedNotification({ task, assignedByRole }) {
  if (!task || assignedByRole !== "ADMIN") {
    return { sent: false, skipped: true, reason: "NOT_ADMIN_ASSIGNMENT" };
  }

  const taskId = task.id || task._id?.toString();
  const assignee = task.assignedTo;
  const adminUser = task.createdBy;

  if (!taskId || !assignee || assignee.role !== "END_USER" || assignee.status !== "ACTIVE") {
    return { sent: false, skipped: true, reason: "INVALID_ASSIGNEE" };
  }

  if (!isValidEmailAddress(assignee.email)) {
    return { sent: false, skipped: true, reason: "MISSING_ASSIGNEE_EMAIL" };
  }

  const dedupKey = `task-assigned:${taskId}:${assignee._id?.toString() || assignee.id}`;
  if (!claimNotificationKey(dedupKey)) {
    return { sent: false, skipped: true, reason: "DUPLICATE_PREVENTED" };
  }

  const assignedAtText = formatReadableDateTime(task.createdAt || new Date());
  const dueDateText = task.deadline
    ? formatReadableDateTime(task.deadline, true)
    : "No due date";
  const adminInfo = adminUser?.name
    ? adminUser.email
      ? `${adminUser.name} (${adminUser.email})`
      : adminUser.name
    : "Administrator";

  const appUrl = buildAppLink(`/employee/tasks/${taskId}`);
  const subject = `[Activity Tracker] New Task Assigned: ${task.title}`;

  const html = renderEmailLayout({
    badgeText: "TASK ASSIGNED",
    badgeColor: { bg: "#eff6ff", text: "#1d4ed8" },
    heading: "You have been assigned a new task",
    intro: `Hello ${assignee.name || "Team Member"}, an administrator has assigned the following task to your account.`,
    rows: [
      { label: "Task Title", value: task.title },
      { label: "Description", value: task.description },
      { label: "Priority", value: task.priority || "MEDIUM" },
      { label: "Assigned Date", value: assignedAtText },
      { label: "Due Date", value: dueDateText },
      { label: "Assigned By", value: adminInfo },
    ],
    ctaLabel: "View Task Details",
    ctaUrl: appUrl,
    footerContext: `Sent to ${assignee.email} by Activity Tracker on behalf of ${adminInfo}.`,
  });

  const text = [
    `New Task Assigned: ${task.title}`,
    `Description: ${task.description}`,
    `Priority: ${task.priority || "MEDIUM"}`,
    `Assigned Date: ${assignedAtText}`,
    `Due Date: ${dueDateText}`,
    `Assigned By: ${adminInfo}`,
    appUrl ? `Link: ${appUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return sendEmail({ to: assignee.email, subject, html, text });
}

/**
 * Rule B (Employee -> Admin): Sends a Daily Work submission email to registered active Admins.
 */
async function sendDailyWorkSubmittedNotification({ entry, submittedByRole }) {
  if (!entry || submittedByRole !== "END_USER") {
    return { sent: false, skipped: true, reason: "NOT_EMPLOYEE_SUBMISSION" };
  }

  const entryId = entry.id || entry._id?.toString();
  const employee = entry.userId || entry.user;
  if (!entryId || !employee) {
    return { sent: false, skipped: true, reason: "MISSING_ENTRY_DETAILS" };
  }

  const employeeName = employee.name || "Employee";
  const employeeEmail = employee.email || "";

  const adminEmails = await getActiveAdminEmails(employeeEmail);
  if (adminEmails.length === 0) {
    return { sent: false, skipped: true, reason: "NO_ACTIVE_ADMIN_EMAILS" };
  }

  const dedupKey = `daily-work-submitted:${entryId}`;
  if (!claimNotificationKey(dedupKey)) {
    return { sent: false, skipped: true, reason: "DUPLICATE_PREVENTED" };
  }

  const displayEmail = employeeEmail || "Unavailable";
  const workDateText = formatReadableDateTime(entry.workDate, true);
  const submittedAtText = formatReadableDateTime(entry.createdAt || new Date());
  const appUrl = buildAppLink("/admin/daily-work");

  const subject = `[Activity Tracker] Daily Work Submitted by ${employeeName}`;

  const html = renderEmailLayout({
    badgeText: "DAILY WORK SUBMITTED",
    badgeColor: { bg: "#ecfdf5", text: "#047857" },
    heading: `${employeeName} submitted a daily work entry`,
    intro: "A new daily work activity entry has been logged and is ready for review.",
    rows: [
      { label: "Employee Name", value: employeeName },
      { label: "Employee Email", value: displayEmail },
      { label: "Work Description", value: entry.description },
      { label: "Work Date", value: workDateText },
      { label: "Submitted At", value: submittedAtText },
    ],
    ctaLabel: "Open Daily Work",
    ctaUrl: appUrl,
    footerContext: `Notification from ${employeeName} (${displayEmail}) sent to Administrator(s).`,
  });

  const text = [
    `Daily Work Submitted by ${employeeName} (${displayEmail})`,
    `Work Date: ${workDateText}`,
    `Submitted At: ${submittedAtText}`,
    `Description: ${entry.description}`,
    appUrl ? `Link: ${appUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return sendEmail({ to: adminEmails, subject, html, text });
}

/**
 * Rule C (Employee Task Completion -> Exclusively Admin):
 * Sends completion notification only when an employee transitions a task to COMPLETED.
 */
async function sendTaskCompletedNotification({
  task,
  previousStatus,
  updatedByRole,
}) {
  if (
    !task ||
    updatedByRole !== "END_USER" ||
    previousStatus === "COMPLETED" ||
    task.status !== "COMPLETED"
  ) {
    return { sent: false, skipped: true, reason: "NOT_EMPLOYEE_COMPLETION" };
  }

  const taskId = task.id || task._id?.toString();
  const employee = task.assignedTo;
  if (!taskId) {
    return { sent: false, skipped: true, reason: "MISSING_TASK_ID" };
  }

  const employeeName = employee?.name || "Employee";
  const employeeEmail = employee?.email || "";

  const adminEmails = await getActiveAdminEmails(employeeEmail);
  if (adminEmails.length === 0) {
    return { sent: false, skipped: true, reason: "NO_ACTIVE_ADMIN_EMAILS" };
  }

  const dedupKey = `task-completed:${taskId}:${previousStatus}->COMPLETED`;
  if (!claimNotificationKey(dedupKey)) {
    return { sent: false, skipped: true, reason: "DUPLICATE_PREVENTED" };
  }

  const completedAtText = formatReadableDateTime(task.updatedAt || new Date());
  const dueDateText = task.deadline
    ? formatReadableDateTime(task.deadline, true)
    : "No due date";
  const appUrl = buildAppLink(`/admin/tasks/${taskId}`);

  const subject = `[Activity Tracker] Task Completed: ${task.title}`;

  const html = renderEmailLayout({
    badgeText: "TASK COMPLETED",
    badgeColor: { bg: "#ecfdf5", text: "#047857" },
    heading: `Task marked as completed by ${employeeName}`,
    intro: `${employeeName} has completed an assigned task in Activity Tracker.`,
    rows: [
      { label: "Employee Name", value: employeeName },
      { label: "Employee Email", value: employeeEmail },
      { label: "Task Title", value: task.title },
      { label: "Description", value: task.description },
      { label: "Priority", value: task.priority || "MEDIUM" },
      { label: "Due Date", value: dueDateText },
      { label: "Completed At", value: completedAtText },
    ],
    ctaLabel: "Review Task Details",
    ctaUrl: appUrl,
    footerContext: `Sent exclusively to Administrator(s) for completed task "${task.title}".`,
  });

  const text = [
    `Task Completed: ${task.title}`,
    `Completed By: ${employeeName}${employeeEmail ? ` (${employeeEmail})` : ""}`,
    `Priority: ${task.priority || "MEDIUM"}`,
    `Due Date: ${dueDateText}`,
    `Completed At: ${completedAtText}`,
    `Description: ${task.description}`,
    appUrl ? `Link: ${appUrl}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  return sendEmail({ to: adminEmails, subject, html, text });
}

function notifyTaskAssigned(params) {
  scheduleNonBlockingNotification("TaskAssigned", () =>
    sendTaskAssignedNotification(params)
  );
}

function notifyDailyWorkSubmitted(params) {
  scheduleNonBlockingNotification("DailyWorkSubmitted", () =>
    sendDailyWorkSubmittedNotification(params)
  );
}

function notifyTaskCompleted(params) {
  scheduleNonBlockingNotification("TaskCompleted", () =>
    sendTaskCompletedNotification(params)
  );
}

module.exports = {
  notifyTaskAssigned,
  notifyDailyWorkSubmitted,
  notifyTaskCompleted,
  sendTaskAssignedNotification,
  sendDailyWorkSubmittedNotification,
  sendTaskCompletedNotification,
  clearNotificationDedupForTesting,
};
