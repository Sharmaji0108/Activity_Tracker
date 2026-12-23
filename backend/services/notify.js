const User = require("../models/User");
const { isValidEmail, sendMail } = require("./mailer");

let vercelWaitUntil = null;
try {
  ({ waitUntil: vercelWaitUntil } = require("@vercel/functions"));
} catch (error) {
  console.warn(
    `[notify] @vercel/functions waitUntil unavailable: ${
      error?.message || error
    }`
  );
  vercelWaitUntil = null;
}

function sanitizeNotifyError(error) {
  let msg =
    error && typeof error.message === "string" && error.message.trim()
      ? error.message.trim()
      : String(error || "Unknown notification error");

  const secrets = [
    process.env.SMTP_PASS,
    process.env.SMTP_USER,
    process.env.JWT_SECRET,
    process.env.MONGODB_URI,
  ].filter((value) => typeof value === "string" && value.length > 0);

  for (const secret of secrets) {
    msg = msg.split(secret).join("[REDACTED]");
  }

  return msg;
}

const DEDUP_TTL_MS = 60 * 1000;
const dedupeMap = new Map();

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

function resolveTimeZone() {
  const candidate = (process.env.APP_TIMEZONE || "").trim() || "Asia/Kolkata";
  try {
    new Intl.DateTimeFormat("en-IN", { timeZone: candidate });
    return candidate;
  } catch (error) {
    console.warn(
      `[notify] Invalid APP_TIMEZONE "${candidate}", falling back to Asia/Kolkata: ${sanitizeNotifyError(
        error
      )}`
    );
    return "Asia/Kolkata";
  }
}

function formatDate(value, dateOnly = false) {
  if (!value) {
    return "Not specified";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Not specified";
  }

  const timeZone = dateOnly ? "UTC" : resolveTimeZone();
  const options = dateOnly
    ? { year: "numeric", month: "short", day: "numeric", timeZone }
    : {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone,
      };

  return new Intl.DateTimeFormat("en-IN", options).format(date);
}

function buildLink(routePath) {
  const raw = (process.env.FRONTEND_URL || "").trim();
  if (!raw) {
    return "";
  }

  const firstOrigin = raw
    .split(",")
    .map((item) => item.trim().replace(/\/+$/, ""))
    .find((url) => /^https?:\/\//i.test(url));

  if (!firstOrigin) {
    return "";
  }

  const cleanPath = routePath.startsWith("/") ? routePath : `/${routePath}`;
  return `${firstOrigin}${cleanPath}`;
}

function claimKey(key) {
  const now = Date.now();
  for (const [k, exp] of dedupeMap.entries()) {
    if (exp <= now) {
      dedupeMap.delete(k);
    }
  }
  const existing = dedupeMap.get(key);
  if (existing && existing > now) {
    return false;
  }
  dedupeMap.set(key, now + DEDUP_TTL_MS);
  return true;
}

function releaseKey(key) {
  dedupeMap.delete(key);
}

function clearNotifyDedupeForTesting() {
  dedupeMap.clear();
}

const VERCEL_REQ_CONTEXT_SYMBOL = Symbol.for("@vercel/request-context");

function canUseVercelWaitUntil() {
  if (typeof vercelWaitUntil !== "function") {
    return false;
  }
  const reqContext = globalThis[VERCEL_REQ_CONTEXT_SYMBOL]?.get?.();
  return typeof reqContext?.waitUntil === "function";
}

async function safe(label, fn) {
  const promise = Promise.resolve()
    .then(fn)
    .catch((error) => {
      console.error(`[notify] ${label} failed: ${sanitizeNotifyError(error)}`);
    });

  if (canUseVercelWaitUntil()) {
    try {
      vercelWaitUntil(promise);
      return;
    } catch (error) {
      console.warn(
        `[notify] waitUntil failed for ${label}; awaiting send directly: ${sanitizeNotifyError(
          error
        )}`
      );
    }
  }

  await promise;
}

async function getActiveAdminEmails(excludeUserId = null) {
  const query = { role: "ADMIN", status: "ACTIVE" };
  if (excludeUserId) {
    query._id = { $ne: excludeUserId };
  }

  const admins = await User.find(query).select("email").lean();
  return admins
    .map((admin) => admin?.email)
    .filter((email) => isValidEmail(email));
}

function renderLayout({ badge, heading, intro, rows, ctaLabel, ctaUrl }) {
  const nonEmptyRows = (rows || []).filter(
    (row) => row && row.value !== undefined && row.value !== null && String(row.value).trim() !== ""
  );

  const rowsHtml = nonEmptyRows
    .map(
      (row) => `
      <tr>
        <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:bold;color:#475569;width:34%;vertical-align:top;">
          ${escapeHtml(row.label)}
        </td>
        <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#0f172a;line-height:1.5;word-break:break-word;">
          ${escapeHtml(row.value).replace(/\n/g, "<br/>")}
        </td>
      </tr>`
    )
    .join("");

  const ctaHtml = ctaUrl
    ? `
      <tr>
        <td style="padding-top:20px;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0">
            <tr>
              <td style="border-radius:6px;background-color:#0f172a;">
                <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:11px 18px;font-family:Arial,Helvetica,sans-serif;font-size:13px;font-weight:bold;color:#ffffff;text-decoration:none;">
                  ${escapeHtml(ctaLabel || "Open Activity Tracker")}
                </a>
              </td>
            </tr>
          </table>
        </td>
      </tr>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:20px 12px;background-color:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="background-color:#0f172a;padding:18px 24px;font-family:Arial,Helvetica,sans-serif;">
              <div style="font-size:16px;font-weight:bold;color:#ffffff;">Activity Tracker</div>
              <div style="font-size:12px;color:#cbd5e1;margin-top:2px;">Team Task &amp; Daily Work Updates</div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td>
                    <span style="display:inline-block;padding:4px 10px;background-color:#e2e8f0;color:#0f172a;font-family:Arial,Helvetica,sans-serif;font-size:11px;font-weight:bold;border-radius:12px;">
                      ${escapeHtml(badge)}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td style="padding-top:12px;font-family:Arial,Helvetica,sans-serif;font-size:19px;font-weight:bold;color:#0f172a;line-height:1.3;">
                    ${escapeHtml(heading)}
                  </td>
                </tr>
                <tr>
                  <td style="padding-top:8px;padding-bottom:18px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#475569;line-height:1.5;">
                    ${escapeHtml(intro)}
                  </td>
                </tr>
                <tr>
                  <td>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-collapse:collapse;">
                      ${rowsHtml}
                    </table>
                  </td>
                </tr>
                ${ctaHtml}
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 24px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#64748b;">
              Automated notification from Activity Tracker.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textLines = [
    heading,
    "",
    intro,
    "",
    ...nonEmptyRows.map((row) => `${row.label}: ${row.value}`),
    ctaUrl ? `\nLink: ${ctaUrl}` : "",
  ].filter((line) => line !== "");

  return { html, text: textLines.join("\n") };
}

function getDocId(doc) {
  if (!doc) return "";
  return String(doc.id || doc._id || "");
}

function formatPerson(person) {
  if (!person) return "";
  return person.email ? `${person.name || "User"} (${person.email})` : person.name || "";
}

/**
 * 1) Admin assigns a task -> assigned ACTIVE END_USER receives email.
 */
function taskCreated({ task, creator, assignee }) {
  return safe("taskCreated", async () => {
    if (!task || !creator || creator.role !== "ADMIN") {
      console.log("[notify] taskCreated skipped: task was not assigned by an ADMIN.");
      return;
    }

    if (!assignee || assignee.role !== "END_USER" || assignee.status !== "ACTIVE") {
      console.log("[notify] taskCreated skipped: assignee is missing, inactive, or not END_USER.");
      return;
    }

    const recipientEmail = (assignee.email || "").trim().toLowerCase();
    if (!isValidEmail(recipientEmail)) {
      console.log("[notify] taskCreated skipped: assignee has no valid email address.");
      return;
    }

    const taskId = getDocId(task);
    const assigneeId = getDocId(assignee);
    const dedupKey = `taskCreated:${taskId}:${assigneeId}`;
    if (!claimKey(dedupKey)) {
      console.log("[notify] taskCreated skipped: duplicate within 60s window.");
      return;
    }

    const ctaUrl = buildLink(`/employee/tasks/${taskId}`);
    const { html, text } = renderLayout({
      badge: "TASK ASSIGNED",
      heading: "A new task has been assigned to you",
      intro: `Hello ${assignee.name || "Team Member"}, an administrator assigned a new task to your account.`,
      rows: [
        { label: "Title", value: task.title },
        { label: "Description", value: task.description },
        { label: "Priority", value: task.priority || "MEDIUM" },
        { label: "Due Date", value: formatDate(task.deadline, true) },
        { label: "Assigned By", value: formatPerson(creator) },
      ],
      ctaLabel: "View Task Details",
      ctaUrl,
    });

    try {
      await sendMail({
        to: recipientEmail,
        subject: `New task assigned: ${task.title}`,
        html,
        text,
        replyTo: isValidEmail(creator.email) ? creator.email : undefined,
      });
      console.log("[notify] taskCreated sent to 1 recipient.");
    } catch (error) {
      releaseKey(dedupKey);
      throw error;
    }
  });
}

/**
 * 2) Employee submits Daily Work -> all ACTIVE ADMINs receive email (never the employee).
 */
function dailyWorkSubmitted({ entry, employee }) {
  return safe("dailyWorkSubmitted", async () => {
    if (!entry || !employee || employee.role !== "END_USER") {
      console.log("[notify] dailyWorkSubmitted skipped: submission not by END_USER.");
      return;
    }

    const entryId = getDocId(entry);
    const employeeId = getDocId(employee);
    const adminEmails = await getActiveAdminEmails(employeeId);

    if (adminEmails.length === 0) {
      console.log("[notify] dailyWorkSubmitted skipped: no active ADMIN email addresses found.");
      return;
    }

    const dedupKey = `dailyWorkSubmitted:${entryId}`;
    if (!claimKey(dedupKey)) {
      console.log("[notify] dailyWorkSubmitted skipped: duplicate within 60s window.");
      return;
    }

    const ctaUrl = buildLink("/admin/daily-work");
    const { html, text } = renderLayout({
      badge: "DAILY WORK SUBMITTED",
      heading: `${employee.name || "Employee"} submitted daily work`,
      intro: "A daily work activity entry has been submitted in Activity Tracker.",
      rows: [
        { label: "Employee", value: formatPerson(employee) },
        { label: "Work Date", value: formatDate(entry.workDate, true) },
        { label: "Description", value: entry.description },
        { label: "Submitted At", value: formatDate(entry.createdAt || new Date(), false) },
      ],
      ctaLabel: "View Daily Work",
      ctaUrl,
    });

    try {
      await sendMail({
        to: adminEmails,
        subject: `Daily work submitted by ${employee.name || "Employee"}`,
        html,
        text,
        replyTo: isValidEmail(employee.email) ? employee.email : undefined,
      });
      console.log(`[notify] dailyWorkSubmitted sent to ${adminEmails.length} recipient(s).`);
    } catch (error) {
      releaseKey(dedupKey);
      throw error;
    }
  });
}

/**
 * 3) Employee marks task COMPLETED -> exclusively ACTIVE ADMINs receive email.
 */
function taskCompleted({ task, employee, previousStatus }) {
  return safe("taskCompleted", async () => {
    if (
      !task ||
      !employee ||
      employee.role !== "END_USER" ||
      previousStatus === "COMPLETED" ||
      task.status !== "COMPLETED"
    ) {
      console.log("[notify] taskCompleted skipped: not an END_USER transition to COMPLETED.");
      return;
    }

    const taskId = getDocId(task);
    const employeeId = getDocId(employee);
    const adminEmails = await getActiveAdminEmails(employeeId);

    if (adminEmails.length === 0) {
      console.log("[notify] taskCompleted skipped: no active ADMIN email addresses found.");
      return;
    }

    const dedupKey = `taskCompleted:${taskId}:${previousStatus}->COMPLETED`;
    if (!claimKey(dedupKey)) {
      console.log("[notify] taskCompleted skipped: duplicate within 60s window.");
      return;
    }

    const ctaUrl = buildLink(`/admin/tasks/${taskId}`);
    const { html, text } = renderLayout({
      badge: "TASK COMPLETED",
      heading: `${employee.name || "Employee"} completed a task`,
      intro: "An assigned task has been marked as completed.",
      rows: [
        { label: "Employee", value: formatPerson(employee) },
        { label: "Task Title", value: task.title },
        { label: "Description", value: task.description },
        { label: "Priority", value: task.priority || "MEDIUM" },
        { label: "Completed At", value: formatDate(task.updatedAt || new Date(), false) },
      ],
      ctaLabel: "Review Task",
      ctaUrl,
    });

    try {
      await sendMail({
        to: adminEmails,
        subject: `${employee.name || "Employee"} completed: ${task.title}`,
        html,
        text,
        replyTo: isValidEmail(employee.email) ? employee.email : undefined,
      });
      console.log(`[notify] taskCompleted sent to ${adminEmails.length} recipient(s).`);
    } catch (error) {
      releaseKey(dedupKey);
      throw error;
    }
  });
}

module.exports = {
  taskCreated,
  dailyWorkSubmitted,
  taskCompleted,
  clearNotifyDedupeForTesting,
};
