const { PubSub } = require("graphql-subscriptions");
const { createGraphQLError } = require("./auth");

/**
 * In-memory PubSub for single-instance Node.js deployments.
 * For multi-instance horizontal scaling, replace this with a shared
 * message broker (e.g., Redis Pub/Sub) so events propagate across instances.
 */
const pubsub = new PubSub();

const ACTIVITY_UPDATED_TOPIC = "ACTIVITY_UPDATED";

const ACTIVITY_EVENT_TYPES = {
  EMPLOYEE_CREATED: "EMPLOYEE_CREATED",
  EMPLOYEE_DEACTIVATED: "EMPLOYEE_DEACTIVATED",
  EMPLOYEE_REACTIVATED: "EMPLOYEE_REACTIVATED",
  EMPLOYEE_DELETED: "EMPLOYEE_DELETED",
  TASK_CREATED: "TASK_CREATED",
  TASK_STATUS_UPDATED: "TASK_STATUS_UPDATED",
  DAILY_WORK_CREATED: "DAILY_WORK_CREATED",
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

function createAuthorizedActivityStream({ auth, verifyActiveSession }) {
  const baseIterator = pubsub.asyncIterableIterator([ACTIVITY_UPDATED_TOPIC]);
  let closed = false;
  let expiryTimer = null;

  const cleanup = async () => {
    if (closed) {
      return { value: undefined, done: true };
    }
    closed = true;

    if (expiryTimer) {
      clearTimeout(expiryTimer);
      expiryTimer = null;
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
        const result = await baseIterator.next();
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

        const payload = result.value;
        const event = payload?.activityUpdated;
        const targetUserId = payload?.targetUserId;
        if (!event) {
          continue;
        }

        if (currentAuth.role === "ADMIN") {
          return { value: { activityUpdated: event }, done: false };
        }

        if (currentAuth.role === "END_USER") {
          if (
            event.type === ACTIVITY_EVENT_TYPES.EMPLOYEE_CREATED ||
            event.type === ACTIVITY_EVENT_TYPES.EMPLOYEE_DEACTIVATED ||
            event.type === ACTIVITY_EVENT_TYPES.EMPLOYEE_REACTIVATED ||
            event.type === ACTIVITY_EVENT_TYPES.EMPLOYEE_DELETED
          ) {
            continue;
          }
          if (targetUserId && targetUserId === currentAuth.userId) {
            return { value: { activityUpdated: event }, done: false };
          }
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

module.exports = {
  pubsub,
  ACTIVITY_UPDATED_TOPIC,
  ACTIVITY_EVENT_TYPES,
  publishActivityEvent,
  createAuthorizedActivityStream,
};
