const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const { GraphQLScalarType, Kind } = require("graphql");

const User = require("../models/User");
const Task = require("../models/Task");
const DailyWorkEntry = require("../models/DailyWorkEntry");
const typeDefs = require("./typeDefs");
const {
  createGraphQLError,
  requireAuth,
  requireAdmin,
  signAuthToken,
} = require("./auth");
const {
  ACTIVITY_EVENT_TYPES,
  publishActivityEvent,
  createAuthorizedActivityStream,
} = require("./pubsub");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_SALT_ROUNDS = 12;

// ==========================================
// Schema Consistency Helpers (from typeDefs)
// ==========================================
function getEnumValuesFromTypeDefs(enumName) {
  const enumDef = typeDefs.definitions.find(
    (def) => def.kind === "EnumTypeDefinition" && def.name.value === enumName
  );
  return enumDef ? enumDef.values.map((val) => val.name.value) : [];
}

const VALID_USER_STATUSES = getEnumValuesFromTypeDefs("UserStatus");
const VALID_TASK_STATUSES = getEnumValuesFromTypeDefs("TaskStatus");
const VALID_TASK_PRIORITIES = getEnumValuesFromTypeDefs("TaskPriority");

// ==========================================
// Validation Helpers
// ==========================================

function assertValidObjectId(id, fieldName = "ID") {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw createGraphQLError(`Invalid ${fieldName}.`, "BAD_USER_INPUT");
  }
}

function getRequiredTrimmedString(value, fieldName) {
  if (typeof value !== "string" || !value.trim()) {
    throw createGraphQLError(`${fieldName} is required.`, "BAD_USER_INPUT");
  }
  return value.trim();
}

function parseDateValue(value) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw createGraphQLError("Invalid DateTime value.", "BAD_USER_INPUT");
    }
    return value;
  }

  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }

  throw createGraphQLError("Invalid DateTime value.", "BAD_USER_INPUT");
}

function isPopulatedDocument(value, expectedField) {
  return Boolean(
    value &&
    typeof value === "object" &&
    !(value instanceof mongoose.Types.ObjectId) &&
    expectedField in value
  );
}

function extractId(value) {
  if (!value) {
    return null;
  }
  if (typeof value === "object" && value._id) {
    return value._id.toString();
  }
  return String(value);
}

// ==========================================
// Custom Scalar: DateTime
// ==========================================
const DateTimeScalar = new GraphQLScalarType({
  name: "DateTime",
  description: "ISO-8601 DateTime scalar",
  serialize(value) {
    return parseDateValue(value).toISOString();
  },
  parseValue(value) {
    return parseDateValue(value);
  },
  parseLiteral(ast) {
    if (ast.kind === Kind.STRING) {
      return parseDateValue(ast.value);
    }
    if (ast.kind === Kind.INT) {
      return parseDateValue(Number(ast.value));
    }
    throw createGraphQLError(
      "DateTime literal must be an ISO string or integer timestamp.",
      "BAD_USER_INPUT"
    );
  },
});

async function setEmployeeAccountStatus({ employeeId, targetStatus, context }) {
  const auth = await requireAuth(context);
  requireAdmin(auth);
  assertValidObjectId(employeeId, "employeeId");

  if (targetStatus === "INACTIVE" && String(employeeId) === auth.userId) {
    throw createGraphQLError(
      "Administrators cannot deactivate their own account.",
      "BAD_USER_INPUT"
    );
  }

  const employee = await User.findById(employeeId);
  if (!employee) {
    throw createGraphQLError("Employee not found.", "NOT_FOUND");
  }

  if (employee.role !== "END_USER") {
    throw createGraphQLError(
      `Only END_USER employee accounts can be ${
        targetStatus === "INACTIVE" ? "deactivated" : "reactivated"
      }.`,
      "BAD_USER_INPUT"
    );
  }

  if (employee.status === targetStatus) {
    throw createGraphQLError(
      `Employee account is already ${
        targetStatus === "INACTIVE" ? "inactive" : "active"
      }.`,
      "BAD_USER_INPUT"
    );
  }

  employee.status = targetStatus;
  await employee.save();

  const updatedEmployee = await User.findById(employee._id).populate(
    "createdBy"
  );

  await publishActivityEvent({
    type:
      targetStatus === "INACTIVE"
        ? ACTIVITY_EVENT_TYPES.EMPLOYEE_DEACTIVATED
        : ACTIVITY_EVENT_TYPES.EMPLOYEE_REACTIVATED,
    message: `Employee ${updatedEmployee.name} was ${
      targetStatus === "INACTIVE" ? "deactivated" : "reactivated"
    }.`,
    targetUserId: null,
    user: updatedEmployee,
  });

  return updatedEmployee;
}

// ==========================================
// Resolvers
// ==========================================
const resolvers = {
  DateTime: DateTimeScalar,

  Query: {
    me: async (_, __, context) => {
      const { user } = await requireAuth(context);
      return user;
    },

    users: async (_, __, context) => {
      const auth = await requireAuth(context);
      requireAdmin(auth);

      return User.find().populate("createdBy").sort({ createdAt: -1 });
    },

    employees: async (_, { status } = {}, context) => {
      const auth = await requireAuth(context);
      requireAdmin(auth);

      const filter = { role: "END_USER" };
      if (status !== undefined && status !== null) {
        if (!VALID_USER_STATUSES.includes(status)) {
          throw createGraphQLError("Invalid employee status.", "BAD_USER_INPUT");
        }
        filter.status = status;
      }

      return User.find(filter).populate("createdBy").sort({ createdAt: -1 });
    },

    tasks: async (_, { status, assignedTo } = {}, context) => {
      const auth = await requireAuth(context);
      const filter = {};

      if (status !== undefined && status !== null) {
        if (!VALID_TASK_STATUSES.includes(status)) {
          throw createGraphQLError("Invalid task status.", "BAD_USER_INPUT");
        }
        filter.status = status;
      }

      if (auth.role === "ADMIN") {
        if (assignedTo !== undefined && assignedTo !== null) {
          assertValidObjectId(assignedTo, "assignedTo");
          filter.assignedTo = assignedTo;
        }
      } else {
        // Employees can only view tasks assigned to their own account.
        filter.assignedTo = auth.userId;
      }

      return Task.find(filter)
        .populate("createdBy")
        .populate("assignedTo")
        .sort({ createdAt: -1 });
    },

    dailyWorkEntries: async (
      _,
      { userId, taskId, workDate } = {},
      context
    ) => {
      const auth = await requireAuth(context);
      const filter = {};

      if (auth.role === "ADMIN") {
        if (userId !== undefined && userId !== null) {
          assertValidObjectId(userId, "userId");
          filter.userId = userId;
        }
      } else {
        // Ignore any frontend-supplied userId for END_USER accounts.
        filter.userId = auth.userId;
      }

      if (taskId !== undefined && taskId !== null) {
        assertValidObjectId(taskId, "taskId");
        filter.taskId = taskId;
      }

      if (workDate !== undefined && workDate !== null) {
        const parsedDate = parseDateValue(workDate);
        const startOfDay = new Date(
          Date.UTC(
            parsedDate.getUTCFullYear(),
            parsedDate.getUTCMonth(),
            parsedDate.getUTCDate(),
            0,
            0,
            0,
            0
          )
        );
        const endOfDay = new Date(
          Date.UTC(
            parsedDate.getUTCFullYear(),
            parsedDate.getUTCMonth(),
            parsedDate.getUTCDate(),
            23,
            59,
            59,
            999
          )
        );
        filter.workDate = { $gte: startOfDay, $lte: endOfDay };
      }

      return DailyWorkEntry.find(filter)
        .populate("userId")
        .populate("taskId")
        .populate("createdBy")
        .sort({ workDate: -1, createdAt: -1 });
    },
  },

  Mutation: {
    login: async (_, { email, password }) => {
      const normalizedEmail = getRequiredTrimmedString(
        email,
        "Email"
      ).toLowerCase();
      if (typeof password !== "string" || !password) {
        throw createGraphQLError("Password is required.", "BAD_USER_INPUT");
      }

      const userWithPassword = await User.findOne({
        email: normalizedEmail,
      }).select("+password");

      if (!userWithPassword) {
        throw createGraphQLError(
          "Invalid email or password.",
          "UNAUTHENTICATED"
        );
      }

      const isPasswordValid = await bcrypt.compare(
        password,
        userWithPassword.password
      );
      if (!isPasswordValid) {
        throw createGraphQLError(
          "Invalid email or password.",
          "UNAUTHENTICATED"
        );
      }

      if (userWithPassword.status !== "ACTIVE") {
        throw createGraphQLError(
          "Your account has been deactivated. Please contact your administrator.",
          "FORBIDDEN"
        );
      }

      const token = signAuthToken(userWithPassword);
      const safeUser = await User.findById(userWithPassword._id).populate(
        "createdBy"
      );

      return {
        token,
        user: safeUser,
      };
    },

    createEmployee: async (_, { input }, context) => {
      const auth = await requireAuth(context);
      requireAdmin(auth);

      if (!input || typeof input !== "object") {
        throw createGraphQLError("Employee input is required.", "BAD_USER_INPUT");
      }

      const name = getRequiredTrimmedString(input.name, "Name");
      const email = getRequiredTrimmedString(input.email, "Email").toLowerCase();
      if (!EMAIL_REGEX.test(email)) {
        throw createGraphQLError(
          "Please provide a valid email address.",
          "BAD_USER_INPUT"
        );
      }

      if (typeof input.password !== "string" || input.password.length < 6) {
        throw createGraphQLError(
          "Password must be at least 6 characters long.",
          "BAD_USER_INPUT"
        );
      }

      const existingUser = await User.findOne({ email });
      if (existingUser) {
        throw createGraphQLError(
          "A user with this email already exists.",
          "BAD_USER_INPUT"
        );
      }

      const hashedPassword = await bcrypt.hash(
        input.password,
        BCRYPT_SALT_ROUNDS
      );

      const createdUser = await User.create({
        name,
        email,
        password: hashedPassword,
        role: "END_USER",
        status: "ACTIVE",
        createdBy: auth.userId,
      });

      const createdEmployee = await User.findById(createdUser._id).populate(
        "createdBy"
      );

      await publishActivityEvent({
        type: ACTIVITY_EVENT_TYPES.EMPLOYEE_CREATED,
        message: `Employee ${createdEmployee.name} was added.`,
        targetUserId: null,
        user: createdEmployee,
      });

      return createdEmployee;
    },

    deactivateEmployee: async (_, { employeeId }, context) =>
      setEmployeeAccountStatus({
        employeeId,
        targetStatus: "INACTIVE",
        context,
      }),

    reactivateEmployee: async (_, { employeeId }, context) =>
      setEmployeeAccountStatus({
        employeeId,
        targetStatus: "ACTIVE",
        context,
      }),

    createTask: async (_, { input }, context) => {
      const auth = await requireAuth(context);

      if (!input || typeof input !== "object") {
        throw createGraphQLError("Task input is required.", "BAD_USER_INPUT");
      }

      const title = getRequiredTrimmedString(input.title, "Task title");
      const description = getRequiredTrimmedString(
        input.description,
        "Task description"
      );

      const priority = input.priority || "MEDIUM";
      if (!VALID_TASK_PRIORITIES.includes(priority)) {
        throw createGraphQLError("Invalid task priority.", "BAD_USER_INPUT");
      }

      const deadline =
        input.deadline !== undefined && input.deadline !== null
          ? parseDateValue(input.deadline)
          : null;

      let targetAssigneeId;
      if (auth.role === "ADMIN") {
        if (!input.assignedTo) {
          throw createGraphQLError(
            "Admin must specify an employee in assignedTo.",
            "BAD_USER_INPUT"
          );
        }
        assertValidObjectId(input.assignedTo, "assignedTo");
        const assignee = await User.findById(input.assignedTo);
        if (!assignee) {
          throw createGraphQLError("Assigned user not found.", "NOT_FOUND");
        }
        if (assignee.status !== "ACTIVE") {
          throw createGraphQLError(
            "Cannot assign a task to an inactive user.",
            "BAD_USER_INPUT"
          );
        }
        if (assignee.role !== "END_USER") {
          throw createGraphQLError(
            "Tasks can only be assigned to END_USER accounts. Assignments to ADMIN accounts are not allowed.",
            "BAD_USER_INPUT"
          );
        }
        targetAssigneeId = assignee._id;
      } else {
        if (
          input.assignedTo !== undefined &&
          input.assignedTo !== null &&
          String(input.assignedTo) !== auth.userId
        ) {
          throw createGraphQLError(
            "Employees can only create tasks assigned to themselves.",
            "FORBIDDEN"
          );
        }
        targetAssigneeId = auth.userId;
      }

      const task = await Task.create({
        title,
        description,
        createdBy: auth.userId,
        assignedTo: targetAssigneeId,
        priority,
        deadline,
      });

      const createdTask = await Task.findById(task._id)
        .populate("createdBy")
        .populate("assignedTo");

      await publishActivityEvent({
        type: ACTIVITY_EVENT_TYPES.TASK_CREATED,
        message: `Task "${createdTask.title}" was assigned to ${
          createdTask.assignedTo?.name || "employee"
        }.`,
        targetUserId: extractId(createdTask.assignedTo),
        user: createdTask.assignedTo,
        task: createdTask,
      });

      return createdTask;
    },

    updateTaskStatus: async (_, { taskId, status }, context) => {
      const auth = await requireAuth(context);
      assertValidObjectId(taskId, "taskId");

      if (!VALID_TASK_STATUSES.includes(status)) {
        throw createGraphQLError("Invalid task status.", "BAD_USER_INPUT");
      }

      const task = await Task.findById(taskId);
      if (!task) {
        throw createGraphQLError("Task not found.", "NOT_FOUND");
      }

      if (
        auth.role !== "ADMIN" &&
        extractId(task.assignedTo) !== auth.userId
      ) {
        throw createGraphQLError(
          "You are only authorized to update the status of tasks assigned to you.",
          "FORBIDDEN"
        );
      }

      task.status = status;
      await task.save();

      const updatedTask = await Task.findById(task._id)
        .populate("createdBy")
        .populate("assignedTo");

      await publishActivityEvent({
        type: ACTIVITY_EVENT_TYPES.TASK_STATUS_UPDATED,
        message: `Task "${updatedTask.title}" status updated to ${updatedTask.status}.`,
        targetUserId: extractId(updatedTask.assignedTo),
        user: updatedTask.assignedTo,
        task: updatedTask,
      });

      return updatedTask;
    },

    createDailyWorkEntry: async (_, { input }, context) => {
      const auth = await requireAuth(context);

      if (!input || typeof input !== "object") {
        throw createGraphQLError(
          "Daily work entry input is required.",
          "BAD_USER_INPUT"
        );
      }

      const description = getRequiredTrimmedString(
        input.description,
        "Work description"
      );
      const workDate = parseDateValue(input.workDate);

      let targetUserId;
      if (auth.role === "ADMIN") {
        if (!input.userId) {
          throw createGraphQLError(
            "Admin must specify an employee in userId.",
            "BAD_USER_INPUT"
          );
        }
        assertValidObjectId(input.userId, "userId");
        const targetEmployee = await User.findById(input.userId);
        if (!targetEmployee) {
          throw createGraphQLError("Employee not found.", "NOT_FOUND");
        }
        if (targetEmployee.role !== "END_USER") {
          throw createGraphQLError(
            "Daily work entries can only be recorded for END_USER employees.",
            "BAD_USER_INPUT"
          );
        }
        if (targetEmployee.status !== "ACTIVE") {
          throw createGraphQLError(
            "Cannot record a daily work entry for an inactive employee.",
            "BAD_USER_INPUT"
          );
        }
        targetUserId = targetEmployee._id;
      } else {
        if (
          input.userId !== undefined &&
          input.userId !== null &&
          String(input.userId) !== auth.userId
        ) {
          throw createGraphQLError(
            "Employees can only create daily work entries for themselves.",
            "FORBIDDEN"
          );
        }
        targetUserId = auth.userId;
      }

      let task = null;
      if (input.taskId !== undefined && input.taskId !== null) {
        assertValidObjectId(input.taskId, "taskId");
        task = await Task.findById(input.taskId);
        if (!task) {
          throw createGraphQLError("Task not found.", "NOT_FOUND");
        }

        if (extractId(task.assignedTo) !== extractId(targetUserId)) {
          if (auth.role === "ADMIN") {
            throw createGraphQLError(
              "The specified task is not assigned to the selected employee.",
              "BAD_USER_INPUT"
            );
          }
          throw createGraphQLError(
            "You can only log daily work against tasks assigned to you.",
            "FORBIDDEN"
          );
        }
      }

      const entry = await DailyWorkEntry.create({
        userId: targetUserId,
        taskId: task ? task._id : null,
        description,
        workDate,
        createdBy: auth.userId,
      });

      const createdEntry = await DailyWorkEntry.findById(entry._id)
        .populate("userId")
        .populate("taskId")
        .populate("createdBy");

      await publishActivityEvent({
        type: ACTIVITY_EVENT_TYPES.DAILY_WORK_CREATED,
        message: `${createdEntry.userId?.name || "Employee"} logged a daily work entry.`,
        targetUserId: extractId(createdEntry.userId),
        user: createdEntry.userId,
        task: createdEntry.taskId || null,
        dailyWorkEntry: createdEntry,
      });

      return createdEntry;
    },
  },

  Subscription: {
    activityUpdated: {
      subscribe: async (_, __, context) => {
        const auth = await requireAuth(context);
        return createAuthorizedActivityStream({
          auth,
          verifyActiveSession: () => requireAuth(context),
        });
      },
    },
  },

  User: {
    id: (parent) => parent.id || parent._id?.toString(),
    createdBy: async (parent) => {
      if (!parent.createdBy) {
        return null;
      }
      if (isPopulatedDocument(parent.createdBy, "email")) {
        return parent.createdBy;
      }
      return User.findById(parent.createdBy);
    },
  },

  Task: {
    id: (parent) => parent.id || parent._id?.toString(),
    createdBy: async (parent) => {
      if (isPopulatedDocument(parent.createdBy, "email")) {
        return parent.createdBy;
      }
      return User.findById(parent.createdBy);
    },
    assignedTo: async (parent) => {
      if (isPopulatedDocument(parent.assignedTo, "email")) {
        return parent.assignedTo;
      }
      return User.findById(parent.assignedTo);
    },
  },

  DailyWorkEntry: {
    id: (parent) => parent.id || parent._id?.toString(),
    user: async (parent) => {
      if (isPopulatedDocument(parent.userId, "email")) {
        return parent.userId;
      }
      return User.findById(parent.userId);
    },
    task: async (parent) => {
      if (!parent.taskId) {
        return null;
      }
      if (isPopulatedDocument(parent.taskId, "title")) {
        return parent.taskId;
      }
      return Task.findById(parent.taskId);
    },
    createdBy: async (parent) => {
      if (isPopulatedDocument(parent.createdBy, "email")) {
        return parent.createdBy;
      }
      return User.findById(parent.createdBy);
    },
  },
};

module.exports = resolvers;
