const { PubSub } = require("graphql-subscriptions");
const { createGraphQLError } = require("./auth");

/**
 * In-memory PubSub for single-instance Node.js deployments.
 * For multi-instance horizontal scaling, replace this with a shared
 * message broker (e.g., Redis Pub/Sub) so events propagate across instances.
 */
const pubsub = new PubSub();

const ACTIVITY_UPDATED_TOPIC = "ACTIVITY_UPDATED";
const DAILY_WORK_ENTRY_CREATED_TOPIC = "DAILY_WORK_ENTRY_CREATED";
const TASK_CREATED_TOPIC = "TASK_CREATED";
const TASK_STATUS_UPDATED_TOPIC = "TASK_STATUS_UPDATED";

const ACTIVITY_EVENT_TYPES = {
  EMPLOYEE_CREATED: "EMPLOYEE_CREATED",
  EMPLOYEE_DEACTIVATED: "EMPLOYEE_DEACTIVATED",
  EMPLOYEE_REACTIVATED: "EMPLOYEE_REACTIVATED",
  EMPLOYEE_DELETED: "EMPLOYEE_DELETED",
  TASK_CREATED: "TASK_CREATED",
  TASK_STATUS_UPDATED: "TASK_STATUS_UPDATED",
  DAILY_WORK_CREATED: "DAILY_WORK_CREATED",
  DAILY_WORK_SEEN: "DAILY_WORK_SEEN",
};

async function publishActivityEvent({
  type,
  message,
  targetUserId = null,
  user = null,
  task = null,
  dailyWorkEntry = null,
}) {
  await pubsub.publish(ACTIVITY_UPDATED_TOPIC, {
    activityUpdated: {
      type,
      message,
      timestamp: new Date(),
      user,
      task,
      dailyWorkEntry,
    },
    targetUserId: targetUserId ? String(targetUserId) : null,
  });
}

function sanitizeUserForLog(user) {
  if (!user || typeof user !== "object") {
    return null;
  }
  return {
    id: user.id || user._id?.toString() || null,
    name: user.name || null,
    email: user.email || null,
    role: user.role || null,
    status: user.status || null,
  };
}

function sanitizeTaskForLog(task) {
  if (!task || typeof task !== "object") {
    return null;
  }
  return {
    id: task.id || task._id?.toString() || null,
    title: task.title || null,
    description: task.description || null,
    status: task.status || null,
    priority: task.priority || null,
    deadline: task.deadline ? new Date(task.deadline).toISOString() : null,
    createdAt: task.createdAt ? new Date(task.createdAt).toISOString() : null,
    updatedAt: task.updatedAt ? new Date(task.updatedAt).toISOString() : null,
    createdBy: sanitizeUserForLog(task.createdBy),
    assignedTo: sanitizeUserForLog(task.assignedTo),
  };
}

function sanitizeDailyWorkForLog(entry) {
  if (!entry || typeof entry !== "object") {
    return null;
  }
  const taskDoc = entry.taskId || entry.task || null;
  return {
    id: entry.id || entry._id?.toString() || null,
    description: entry.description || null,
    workDate: entry.workDate ? new Date(entry.workDate).toISOString() : null,
    createdAt: entry.createdAt ? new Date(entry.createdAt).toISOString() : null,
    updatedAt: entry.updatedAt ? new Date(entry.updatedAt).toISOString() : null,
    user: sanitizeUserForLog(entry.userId || entry.user),
    task:
      taskDoc && typeof taskDoc === "object"
        ? {
            id: taskDoc.id || taskDoc._id?.toString() || null,
            title: taskDoc.title || null,
            status: taskDoc.status || null,
            priority: taskDoc.priority || null,
          }
        : null,
    createdBy: sanitizeUserForLog(entry.createdBy),
  };
}

async function publishDailyWorkEntryCreated({ entry, targetUserId = null }) {
  const safePayload = sanitizeDailyWorkForLog(entry);
  const entryId = safePayload?.id || "N/A";
  const workDate = safePayload?.workDate || "N/A";
  const employeeName = safePayload?.user?.name || "N/A";
  const employeeEmail = safePayload?.user?.email || "N/A";
  const taskTitle = safePayload?.task?.title || "General Work";
  const taskStatus = safePayload?.task?.status || "N/A";
  const createdBy = safePayload?.createdBy?.name || "N/A";

  console.log(
    [
      "========================================",
      "NEW DAILY WORK ENTRY EVENT",
      "========================================",
      "Event: dailyWorkEntryCreated",
      `Entry ID: ${entryId}`,
      `Description: ${safePayload?.description || ""}`,
      `Work Date: ${workDate}`,
      `Employee Name: ${employeeName}`,
      `Employee Email: ${employeeEmail}`,
      `Task Title: ${taskTitle}`,
      `Task Status: ${taskStatus}`,
      `Created By: ${createdBy}`,
      `Payload: ${JSON.stringify(safePayload, null, 2)}`,
      "========================================",
    ].join("\n")
  );

  await pubsub.publish(DAILY_WORK_ENTRY_CREATED_TOPIC, {
    dailyWorkEntryCreated: entry,
    targetUserId: targetUserId ? String(targetUserId) : null,
  });
}

async function publishTaskCreated({ task, targetUserId = null }) {
  const safePayload = sanitizeTaskForLog(task);
  const taskId = safePayload?.id || "N/A";
  const assignedTo = safePayload?.assignedTo?.name || "N/A";
  const assignedEmail = safePayload?.assignedTo?.email || "N/A";
  const createdBy = safePayload?.createdBy?.name || "N/A";

  console.log(
    [
      "========================================",
      "NEW TASK CREATED EVENT",
      "========================================",
      "Event: taskCreated",
      `Task ID: ${taskId}`,
      `Title: ${safePayload?.title || ""}`,
      `Description: ${safePayload?.description || ""}`,
      `Status: ${safePayload?.status || "N/A"}`,
      `Priority: ${safePayload?.priority || "N/A"}`,
      `Assigned To: ${assignedTo}`,
      `Assigned Employee Email: ${assignedEmail}`,
      `Created By: ${createdBy}`,
      `Payload: ${JSON.stringify(safePayload, null, 2)}`,
      "========================================",
    ].join("\n")
  );

  await pubsub.publish(TASK_CREATED_TOPIC, {
    taskCreated: task,
    targetUserId: targetUserId ? String(targetUserId) : null,
  });
}

async function publishTaskStatusUpdated({
  task,
  previousStatus = null,
  targetUserId = null,
}) {
  const safePayload = sanitizeTaskForLog(task);
  const taskId = safePayload?.id || "N/A";
  const assignedTo = safePayload?.assignedTo?.name || "Deleted employee";

  console.log(
    [
      "========================================",
      "TASK STATUS UPDATED EVENT",
      "========================================",
      "Event: taskStatusUpdated",
      `Task ID: ${taskId}`,
      `Title: ${safePayload?.title || ""}`,
      `Description: ${safePayload?.description || ""}`,
      `Previous Status: ${previousStatus || "N/A"}`,
      `New Status: ${safePayload?.status || "N/A"}`,
      `Assigned To: ${assignedTo}`,
      `Payload: ${JSON.stringify(
        { ...safePayload, previousStatus: previousStatus || null },
        null,
        2
      )}`,
      "========================================",
    ].join("\n")
  );

  await pubsub.publish(TASK_STATUS_UPDATED_TOPIC, {
    taskStatusUpdated: task,
    targetUserId: targetUserId ? String(targetUserId) : null,
  });
}

function createAuthorizedTopicStream({
  topic,
  auth,
  verifyActiveSession,
  transformAuthorizedPayload,
}) {
  const baseIterator = pubsub.asyncIterableIterator([topic]);
  let closed = false;
  let expiryTimer = null;
  let resolveCloseSignal = null;
  const closeSignal = new Promise((resolve) => {
    resolveCloseSignal = resolve;
  });

  const cleanup = async () => {
    if (closed) {
      return { value: undefined, done: true };
    }
    closed = true;

    if (expiryTimer) {
      clearTimeout(expiryTimer);
      expiryTimer = null;
    }

    if (resolveCloseSignal) {
      resolveCloseSignal({ value: undefined, done: true });
      resolveCloseSignal = null;
    }

    if (typeof baseIterator.return === "function") {
      await baseIterator.return();
    }

    return { value: undefined, done: true };
  };

  const expMs = auth?.decoded?.exp ? auth.decoded.exp * 1000 : null;
  if (expMs) {
    const remainingMs = expMs - Date.now();
    if (remainingMs <= 0) {
      cleanup();
      throw createGraphQLError(
        "Authentication token has expired.",
        "UNAUTHENTICATED"
      );
    }

    expiryTimer = setTimeout(() => {
      cleanup();
    }, remainingMs);

    if (typeof expiryTimer.unref === "function") {
      expiryTimer.unref();
    }
  }

  return {
    async next() {
      while (!closed) {
        const result = await Promise.race([baseIterator.next(), closeSignal]);
        if (result.done || closed) {
          await cleanup();
          return { value: undefined, done: true };
        }

        let currentAuth;
        try {
          currentAuth = await verifyActiveSession();
        } catch (error) {
          await cleanup();
          throw error;
        }

        const authorizedValue = transformAuthorizedPayload(
          result.value,
          currentAuth
        );
        if (authorizedValue) {
          return { value: authorizedValue, done: false };
        }
      }

      return { value: undefined, done: true };
    },
    return: cleanup,
    async throw(error) {
      await cleanup();
      throw error;
    },
    [Symbol.asyncIterator]() {
      return this;
    },
  };
}

function createAuthorizedActivityStream({ auth, verifyActiveSession }) {
  return createAuthorizedTopicStream({
    topic: ACTIVITY_UPDATED_TOPIC,
    auth,
    verifyActiveSession,
    transformAuthorizedPayload(payload, currentAuth) {
      const event = payload?.activityUpdated;
      const targetUserId = payload?.targetUserId;
      if (!event) {
        return null;
      }

      if (currentAuth.role === "ADMIN") {
        return { activityUpdated: event };
      }

      if (currentAuth.role === "END_USER") {
        if (
          event.type === ACTIVITY_EVENT_TYPES.EMPLOYEE_CREATED ||
          event.type === ACTIVITY_EVENT_TYPES.EMPLOYEE_DEACTIVATED ||
          event.type === ACTIVITY_EVENT_TYPES.EMPLOYEE_REACTIVATED ||
          event.type === ACTIVITY_EVENT_TYPES.EMPLOYEE_DELETED
        ) {
          return null;
        }
        if (targetUserId && targetUserId === currentAuth.userId) {
          return { activityUpdated: event };
        }
      }

      return null;
    },
  });
}

function createUserScopedStream({
  topic,
  payloadField,
  auth,
  verifyActiveSession,
}) {
  return createAuthorizedTopicStream({
    topic,
    auth,
    verifyActiveSession,
    transformAuthorizedPayload(payload, currentAuth) {
      const entity = payload?.[payloadField];
      const targetUserId = payload?.targetUserId;
      if (!entity) {
        return null;
      }

      if (currentAuth.role === "ADMIN") {
        return { [payloadField]: entity };
      }

      if (
        currentAuth.role === "END_USER" &&
        targetUserId &&
        targetUserId === currentAuth.userId
      ) {
        return { [payloadField]: entity };
      }

      return null;
    },
  });
}

function createAuthorizedDailyWorkStream({ auth, verifyActiveSession }) {
  return createUserScopedStream({
    topic: DAILY_WORK_ENTRY_CREATED_TOPIC,
    payloadField: "dailyWorkEntryCreated",
    auth,
    verifyActiveSession,
  });
}

function createAuthorizedTaskCreatedStream({ auth, verifyActiveSession }) {
  return createUserScopedStream({
    topic: TASK_CREATED_TOPIC,
    payloadField: "taskCreated",
    auth,
    verifyActiveSession,
  });
}

function createAuthorizedTaskStatusUpdatedStream({ auth, verifyActiveSession }) {
  return createUserScopedStream({
    topic: TASK_STATUS_UPDATED_TOPIC,
    payloadField: "taskStatusUpdated",
    auth,
    verifyActiveSession,
  });
}

module.exports = {
  pubsub,
  ACTIVITY_UPDATED_TOPIC,
  DAILY_WORK_ENTRY_CREATED_TOPIC,
  TASK_CREATED_TOPIC,
  TASK_STATUS_UPDATED_TOPIC,
  ACTIVITY_EVENT_TYPES,
  publishActivityEvent,
  publishDailyWorkEntryCreated,
  publishTaskCreated,
  publishTaskStatusUpdated,
  createAuthorizedActivityStream,
  createAuthorizedDailyWorkStream,
  createAuthorizedTaskCreatedStream,
  createAuthorizedTaskStatusUpdatedStream,
};
