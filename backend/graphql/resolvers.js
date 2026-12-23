const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const { GraphQLScalarType, Kind } = require("graphql");

const User = require("../models/User");
const Task = require("../models/Task");
const DailyWorkEntry = require("../models/DailyWorkEntry");
const Note = require("../models/Note");
const typeDefs = require("./typeDefs");
const {
  DEFAULT_AVATAR_ID,
  isValidStoredAvatarId,
  isSelectableAvatarId,
  resolveAvatarId,
} = require("../constants/avatarCatalog");
const {
  assertUserCanAccessTask,
  validateAuthorizedTaskIds,
  validateAuthorizedLinkedItems,
  searchAuthorizedTasks,
  searchAuthorizedLinkedItems,
  syncNoteTaskLinks,
  syncNoteLinkedEntities,
  linkNoteToTask,
  unlinkNoteFromTask,
  getNotesByLinkedEntity,
  getLinkedNotesByTask,
  getLinkedTasksByNote,
  getLinkedEntitiesByNote,
  hydrateLinkedMaps,
  removeLinksForNote,
  removeLinksForTask,
  removeLinksForDailyWork,
} = require("../services/noteTaskLinkService");
const {
  createGraphQLError,
  requireAuth,
  requireAdmin,
  signAuthToken,
} = require("./auth");
const {
  taskCreated,
  dailyWorkSubmitted,
  taskCompleted,
} = require("../services/notify");
const {
  ACTIVITY_EVENT_TYPES,
  publishActivityEvent,
  publishDailyWorkEntryCreated,
  publishTaskCreated,
  publishTaskStatusUpdated,
  createAuthorizedActivityStream,
  createAuthorizedDailyWorkStream,
  createAuthorizedTaskCreatedStream,
  createAuthorizedTaskStatusUpdatedStream,
} = require("./pubsub");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_SALT_ROUNDS = 12;
const { NOTE_COLORS } = Note;

const NOTE_COLOR_ALIASES = {
  white: "#ffffff",
  default: "#ffffff",
  yellow: "#fef9c3",
  "light yellow": "#fef9c3",
  green: "#dcfce7",
  "light green": "#dcfce7",
  blue: "#dbeafe",
  "light blue": "#dbeafe",
  pink: "#fce7f3",
  "light pink": "#fce7f3",
  purple: "#f3e8ff",
  "light purple": "#f3e8ff",
};

function normalizeNoteColor(color) {
  if (color === undefined || color === null || color === "") {
    return "#ffffff";
  }
  if (typeof color !== "string") {
    throw createGraphQLError("Invalid note color.", "BAD_USER_INPUT");
  }
  const normalized = color.trim().toLowerCase();
  if (NOTE_COLORS.includes(normalized)) {
    return normalized;
  }
  if (NOTE_COLOR_ALIASES[normalized]) {
    return NOTE_COLOR_ALIASES[normalized];
  }
  throw createGraphQLError("Invalid note color.", "BAD_USER_INPUT");
}

function sanitizeNoteLabels(labels) {
  if (labels === undefined || labels === null) {
    return [];
  }
  if (!Array.isArray(labels)) {
    throw createGraphQLError("Labels must be an array of strings.", "BAD_USER_INPUT");
  }
  const seen = new Set();
  const sanitized = [];
  for (const item of labels) {
    if (typeof item !== "string") {
      continue;
    }
    const trimmed = item.trim();
    if (!trimmed) {
      continue;
    }
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      sanitized.push(trimmed.slice(0, 40));
    }
    if (sanitized.length >= 20) {
      break;
    }
  }
  return sanitized;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildOwnedNotesQuery({ userId, isArchived, search, label }) {
  const filter = {
    userId,
    isArchived,
  };

  if (typeof label === "string" && label.trim()) {
    filter.labels = {
      $regex: new RegExp(`^${escapeRegex(label.trim())}$`, "i"),
    };
  }

  if (typeof search === "string" && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), "i");
    filter.$or = [{ title: regex }, { content: regex }];
  }

  return filter;
}

async function findOwnedNoteOrThrow(noteId, authenticatedUserId) {
  assertValidObjectId(noteId, "noteId");
  const note = await Note.findOne({
    _id: noteId,
    userId: authenticatedUserId,
  });
  if (!note) {
    throw createGraphQLError("Note not found.", "NOT_FOUND");
  }
  return note;
}

// ==========================================
// Schema Consistency Helpers (from typeDefs)
// ==========================================
function getEnumValuesFromTypeDefs(enumName) {
  const enumDef = typeDefs.definitions.find(
    (def) => def.kind === "EnumTypeDefinition" && def.name.value === enumName
  );
  return enumDef ? enumDef.values.map((val) => val.name.value) : [];
}

const VALID_EMPLOYEE_STATUSES = getEnumValuesFromTypeDefs("EmployeeStatus");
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

function buildUtcDayRange(dateValue) {
  const parsedDate = parseDateValue(dateValue);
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
  return { $gte: startOfDay, $lte: endOfDay };
}

function isValidTimeZone(tz) {
  if (!tz || typeof tz !== "string") {
    return false;
  }
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
}

function resolveEffectiveTimeZone(requestedTimeZone) {
  if (isValidTimeZone(process.env.APP_TIMEZONE)) {
    return process.env.APP_TIMEZONE.trim();
  }
  if (isValidTimeZone(requestedTimeZone)) {
    return requestedTimeZone.trim();
  }
  if (isValidTimeZone(process.env.TZ)) {
    return process.env.TZ.trim();
  }
  return "UTC";
}

function getDateKeyInTimeZone(date, timeZone) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const map = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = part.value;
    }
  }
  return `${map.year}-${map.month}-${map.day}`;
}

function parseDateKeyOrThrow(rawDateKey) {
  const trimmed = typeof rawDateKey === "string" ? rawDateKey.trim() : "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    throw createGraphQLError("Date must be in YYYY-MM-DD format.", "BAD_USER_INPUT");
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    throw createGraphQLError("Invalid calendar date.", "BAD_USER_INPUT");
  }
  return { year, month, day, dateKey: trimmed };
}

function getTimeZoneOffsetMs(date, timeZone) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const map = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = part.value;
    }
  }
  const hour = map.hour === "24" ? "00" : map.hour;
  const zonedAsUtc = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    Number(hour),
    Number(map.minute),
    Number(map.second),
    date.getUTCMilliseconds()
  );
  return zonedAsUtc - date.getTime();
}

function toZonedUtcInstant(year, month, day, hour, minute, second, ms, timeZone) {
  const guessUtc = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  const offset1 = getTimeZoneOffsetMs(new Date(guessUtc), timeZone);
  const pass1 = guessUtc - offset1;
  const offset2 = getTimeZoneOffsetMs(new Date(pass1), timeZone);
  return new Date(guessUtc - offset2);
}

function buildZonedDayRange(dateKey, timeZone) {
  const { year, month, day } = parseDateKeyOrThrow(dateKey);
  return {
    $gte: toZonedUtcInstant(year, month, day, 0, 0, 0, 0, timeZone),
    $lte: toZonedUtcInstant(year, month, day, 23, 59, 59, 999, timeZone),
  };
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

function getDeletedEmployeePlaceholder(fallbackDate) {
  const timestamp = fallbackDate || new Date(0);
  return {
    id: "deleted-employee",
    name: "Deleted employee",
    email: "",
    role: "END_USER",
    status: "INACTIVE",
    avatarId: DEFAULT_AVATAR_ID,
    createdBy: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

async function resolveUserReference(refValue, isDeletedFlag, fallbackDate) {
  if (isDeletedFlag || !refValue) {
    return getDeletedEmployeePlaceholder(fallbackDate);
  }
  if (isPopulatedDocument(refValue, "email")) {
    return refValue;
  }
  const userDoc = await User.findById(refValue);
  if (!userDoc) {
    return getDeletedEmployeePlaceholder(fallbackDate);
  }
  return userDoc;
}

async function supportsMongoTransactions() {
  try {
    const adminDb = mongoose.connection?.db?.admin();
    if (!adminDb) {
      return false;
    }
    const info = await adminDb.command({ hello: 1 });
    return Boolean(info?.setName || info?.msg === "isdbgrid");
  } catch {
    return false;
  }
}

async function runWithOptionalTransaction(work) {
  const canUseTransactions = await supportsMongoTransactions();
  if (!canUseTransactions) {
    return work(null);
  }

  const session = await mongoose.startSession();
  try {
    let result;
    try {
      await session.withTransaction(async () => {
        result = await work(session);
      });
      return result;
    } catch (error) {
      const msg = String(error?.message || "");
      const isUnsupportedTxn =
        error?.code === 20 ||
        error?.codeName === "IllegalOperation" ||
        msg.includes("replica set") ||
        msg.includes("retryable writes") ||
        msg.includes("Transaction numbers are only allowed");
      if (!isUnsupportedTxn) {
        throw error;
      }
      return work(null);
    }
  } finally {
    await session.endSession();
  }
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

async function setEmployeeAccountStatus({
  employeeId,
  targetStatus,
  context,
  requireChange = false,
}) {
  const auth = await requireAuth(context);
  requireAdmin(auth);
  assertValidObjectId(employeeId, "employeeId");

  if (!VALID_EMPLOYEE_STATUSES.includes(targetStatus)) {
    throw createGraphQLError("Invalid employee status.", "BAD_USER_INPUT");
  }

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
      "Only END_USER employee accounts can have their status updated.",
      "BAD_USER_INPUT"
    );
  }

  if (employee.status === targetStatus) {
    if (requireChange) {
      throw createGraphQLError(
        `Employee account is already ${
          targetStatus === "INACTIVE" ? "inactive" : "active"
        }.`,
        "BAD_USER_INPUT"
      );
    }
    return User.findById(employee._id).populate("createdBy");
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
async function attachLinkedTasksToNotes(notes, auth) {
  if (!Array.isArray(notes) || !notes.length) {
    return [];
  }
  const noteIds = notes.map((note) => note._id || note.id).filter(Boolean);
  const { tasksByNoteMap, entitiesByNoteMap } = await hydrateLinkedMaps(
    noteIds,
    auth
  );
  return notes.map((note) => {
    const plain = typeof note.toObject === "function" ? note.toObject() : { ...note };
    const id = (plain._id || plain.id)?.toString();
    plain.id = id;
    plain.linkedTasks = tasksByNoteMap.get(id) || [];
    plain.linkedEntities = entitiesByNoteMap.get(id) || [];
    return plain;
  });
}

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
        if (!VALID_EMPLOYEE_STATUSES.includes(status)) {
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
      { userId, workDate } = {},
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

      if (workDate !== undefined && workDate !== null) {
        filter.workDate = buildUtcDayRange(workDate);
      }

      return DailyWorkEntry.find(filter)
        .populate("userId")
        .populate("createdBy")
        .sort({ workDate: -1, createdAt: -1 });
    },

    adminDailySummary: async (_, { date, timeZone } = {}, context) => {
      const auth = await requireAuth(context);
      requireAdmin(auth);

      const effectiveTimeZone = resolveEffectiveTimeZone(timeZone);
      const targetDateKey =
        date !== undefined && date !== null && String(date).trim()
          ? parseDateKeyOrThrow(date).dateKey
          : getDateKeyInTimeZone(new Date(), effectiveTimeZone);

      const [todayTasksSubmitted, todayDailyWorkSubmitted] = await Promise.all([
        Task.countDocuments({
          createdAt: buildZonedDayRange(targetDateKey, effectiveTimeZone),
        }),
        DailyWorkEntry.countDocuments({
          workDate: buildUtcDayRange(`${targetDateKey}T00:00:00.000Z`),
        }),
      ]);

      return {
        date: targetDateKey,
        todayTasksSubmitted,
        todayDailyWorkSubmitted,
      };
    },

    dailyWorkReport: async (_, { workDate, userId }, context) => {
      const auth = await requireAuth(context);
      requireAdmin(auth);

      if (workDate === undefined || workDate === null) {
        throw createGraphQLError("Work date is required.", "BAD_USER_INPUT");
      }

      const filter = {
        workDate: buildUtcDayRange(workDate),
      };

      if (userId !== undefined && userId !== null) {
        assertValidObjectId(userId, "userId");
        filter.userId = userId;
      }

      return DailyWorkEntry.find(filter)
        .populate("userId")
        .populate("createdBy")
        .sort({ workDate: -1, createdAt: -1 });
    },

    adminDailySummary: async (_, { date, timeZone } = {}, context) => {
      const auth = await requireAuth(context);
      requireAdmin(auth);

      const effectiveTimeZone = resolveEffectiveTimeZone(timeZone);
      const targetDateKey =
        date !== undefined && date !== null && String(date).trim()
          ? parseDateKeyOrThrow(date).dateKey
          : getDateKeyInTimeZone(new Date(), effectiveTimeZone);

      const [todayTasksSubmitted, todayDailyWorkSubmitted] = await Promise.all([
        Task.countDocuments({
          createdAt: buildZonedDayRange(targetDateKey, effectiveTimeZone),
        }),
        DailyWorkEntry.countDocuments({
          workDate: buildUtcDayRange(`${targetDateKey}T00:00:00.000Z`),
        }),
      ]);

      return {
        date: targetDateKey,
        todayTasksSubmitted,
        todayDailyWorkSubmitted,
      };
    },

    notes: async (_, { search, label } = {}, context) => {
      const auth = await requireAuth(context);
      const filter = buildOwnedNotesQuery({
        userId: auth.userId,
        isArchived: false,
        search,
        label,
      });

      const notes = await Note.find(filter).sort({ isPinned: -1, updatedAt: -1 });
      return attachLinkedTasksToNotes(notes, auth);
    },

    archivedNotes: async (_, { search, label } = {}, context) => {
      const auth = await requireAuth(context);
      const filter = buildOwnedNotesQuery({
        userId: auth.userId,
        isArchived: true,
        search,
        label,
      });

      const notes = await Note.find(filter).sort({ updatedAt: -1 });
      return attachLinkedTasksToNotes(notes, auth);
    },

    floatingNotes: async (_, __, context) => {
      const auth = await requireAuth(context);
      const notes = await Note.find({
        userId: auth.userId,
        isArchived: false,
        isFloating: true,
      }).sort({ floatingZIndex: 1, updatedAt: 1 });

      return attachLinkedTasksToNotes(notes, auth);
    },

    task: async (_, { taskId }, context) => {
      const auth = await requireAuth(context);
      const task = await assertUserCanAccessTask(taskId, auth);
      await task.populate(["createdBy", "assignedTo"]);
      return task;
    },

    searchTasks: async (_, { search }, context) => {
      const auth = await requireAuth(context);
      return searchAuthorizedTasks(search, auth);
    },

    searchWorkItems: async (_, { search }, context) => {
      const auth = await requireAuth(context);
      return searchAuthorizedLinkedItems(search, auth);
    },

    getNotesByTask: async (_, { taskId }, context) => {
      const auth = await requireAuth(context);
      const notes = await getLinkedNotesByTask(taskId, auth);
      return attachLinkedTasksToNotes(notes, auth);
    },

    getNotesByEntity: async (_, { entityType, entityId }, context) => {
      const auth = await requireAuth(context);
      const notes = await getNotesByLinkedEntity(entityType, entityId, auth);
      return attachLinkedTasksToNotes(notes, auth);
    },

    getTasksByNote: async (_, { noteId }, context) => {
      const auth = await requireAuth(context);
      return getLinkedTasksByNote(noteId, auth);
    },

    getEntitiesByNote: async (_, { noteId }, context) => {
      const auth = await requireAuth(context);
      return getLinkedEntitiesByNote(noteId, auth);
    },

    searchNotes: async (_, { search } = {}, context) => {
      const auth = await requireAuth(context);
      const filter = buildOwnedNotesQuery({
        userId: auth.userId,
        isArchived: false,
        search,
      });

      const notes = await Note.find(filter).sort({ isPinned: -1, updatedAt: -1 });
      return attachLinkedTasksToNotes(notes, auth);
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

    updateMyAvatar: async (_, { avatarId }, context) => {
      const auth = await requireAuth(context);
      const normalizedAvatarId =
        typeof avatarId === "string" ? avatarId.trim() : "";

      const canKeepRetiredSelfAvatar =
        isValidStoredAvatarId(normalizedAvatarId) &&
        auth.user.avatarId === normalizedAvatarId;

      if (!isSelectableAvatarId(normalizedAvatarId) && !canKeepRetiredSelfAvatar) {
        throw createGraphQLError(
          "Invalid or unsupported avatar selection.",
          "BAD_USER_INPUT"
        );
      }

      const updatedUser = await User.findByIdAndUpdate(
        auth.userId,
        { $set: { avatarId: normalizedAvatarId } },
        { returnDocument: "after", runValidators: true }
      ).populate("createdBy");

      if (!updatedUser) {
        throw createGraphQLError("User account not found.", "NOT_FOUND");
      }

      return updatedUser;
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

    setEmployeeStatus: async (_, { employeeId, status }, context) =>
      setEmployeeAccountStatus({
        employeeId,
        targetStatus: status,
        context,
        requireChange: false,
      }),

    deactivateEmployee: async (_, { employeeId }, context) =>
      setEmployeeAccountStatus({
        employeeId,
        targetStatus: "INACTIVE",
        context,
        requireChange: true,
      }),

    reactivateEmployee: async (_, { employeeId }, context) =>
      setEmployeeAccountStatus({
        employeeId,
        targetStatus: "ACTIVE",
        context,
        requireChange: true,
      }),

    deleteEmployee: async (_, { employeeId }, context) => {
      const auth = await requireAuth(context);
      requireAdmin(auth);
      assertValidObjectId(employeeId, "employeeId");

      if (String(employeeId) === auth.userId) {
        throw createGraphQLError(
          "Administrators cannot delete their own account.",
          "BAD_USER_INPUT"
        );
      }

      const employee = await User.findById(employeeId);
      if (!employee) {
        throw createGraphQLError("Employee not found.", "NOT_FOUND");
      }

      if (employee.role !== "END_USER") {
        throw createGraphQLError(
          "Only END_USER employee accounts can be deleted.",
          "BAD_USER_INPUT"
        );
      }

      await runWithOptionalTransaction(async (session) => {
        const sessionOptions = session ? { session } : {};

        const deletedUser = await User.findOneAndDelete(
          { _id: employee._id, role: "END_USER" },
          sessionOptions
        );

        if (!deletedUser) {
          throw createGraphQLError("Employee not found.", "NOT_FOUND");
        }

        await Task.updateMany(
          { assignedTo: employee._id },
          { $set: { assignedTo: null, assignedToDeleted: true } },
          sessionOptions
        );

        await Task.updateMany(
          { createdBy: employee._id },
          { $set: { createdBy: null, createdByDeleted: true } },
          sessionOptions
        );

        await DailyWorkEntry.updateMany(
          { userId: employee._id },
          { $set: { userId: null, userDeleted: true } },
          sessionOptions
        );

        await DailyWorkEntry.updateMany(
          { createdBy: employee._id },
          { $set: { createdBy: null, createdByDeleted: true } },
          sessionOptions
        );

        await User.updateMany(
          { createdBy: employee._id },
          { $set: { createdBy: null } },
          sessionOptions
        );
      });

      await publishActivityEvent({
        type: ACTIVITY_EVENT_TYPES.EMPLOYEE_DELETED,
        message: "An employee account was permanently deleted.",
        targetUserId: null,
        user: null,
      });

      return true;
    },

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

      await publishTaskCreated({
        task: createdTask,
        targetUserId: extractId(createdTask.assignedTo),
      });

      try {
        await taskCreated({
          task: createdTask,
          creator: auth.user,
          assignee: createdTask.assignedTo,
        });
      } catch (notifyError) {
        console.error(
          `[resolvers] createTask notification failed: ${
            notifyError?.message || notifyError
          }`
        );
      }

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

      const previousStatus = task.status;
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

      await publishTaskStatusUpdated({
        task: updatedTask,
        previousStatus,
        targetUserId: extractId(updatedTask.assignedTo),
      });

      try {
        await taskCompleted({
          task: updatedTask,
          employee: auth.user,
          previousStatus,
        });
      } catch (notifyError) {
        console.error(
          `[resolvers] updateTaskStatus notification failed: ${
            notifyError?.message || notifyError
          }`
        );
      }

      return updatedTask;
    },

    deleteTask: async (_, { taskId }, context) => {
      const auth = await requireAuth(context);
      assertValidObjectId(taskId, "taskId");

      const task = await Task.findById(taskId);
      if (!task) {
        throw createGraphQLError("Task not found.", "NOT_FOUND");
      }

      if (
        auth.role !== "ADMIN" &&
        extractId(task.assignedTo) !== auth.userId
      ) {
        throw createGraphQLError(
          "You are only authorized to delete tasks assigned to you.",
          "FORBIDDEN"
        );
      }

      await runWithOptionalTransaction(async (session) => {
        const sessionOptions = session ? { session } : {};

        await removeLinksForTask(task._id, session);

        const deletedTask = await Task.findByIdAndDelete(
          task._id,
          sessionOptions
        );

        if (!deletedTask) {
          throw createGraphQLError("Task not found.", "NOT_FOUND");
        }
      });

      return true;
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

      const entry = await DailyWorkEntry.create({
        userId: targetUserId,
        description,
        workDate,
        createdBy: auth.userId,
      });

      const createdEntry = await DailyWorkEntry.findById(entry._id)
        .populate("userId")
        .populate("createdBy");

      await publishActivityEvent({
        type: ACTIVITY_EVENT_TYPES.DAILY_WORK_CREATED,
        message: `${createdEntry.userId?.name || "Employee"} logged a daily work entry.`,
        targetUserId: extractId(createdEntry.userId),
        user: createdEntry.userId,
        task: null,
        dailyWorkEntry: createdEntry,
      });

      await publishDailyWorkEntryCreated({
        entry: createdEntry,
        targetUserId: extractId(createdEntry.userId),
      });

      try {
        await dailyWorkSubmitted({
          entry: createdEntry,
          employee: auth.user,
        });
      } catch (notifyError) {
        console.error(
          `[resolvers] createDailyWorkEntry notification failed: ${
            notifyError?.message || notifyError
          }`
        );
      }

      return createdEntry;
    },

    markDailyWorkAsSeen: async (_, { id }, context) => {
      const auth = await requireAuth(context);
      requireAdmin(auth);
      assertValidObjectId(id, "id");

      const existing = await DailyWorkEntry.findById(id);
      if (!existing) {
        throw createGraphQLError("Daily work entry not found.", "NOT_FOUND");
      }

      if (existing.adminSeen) {
        await existing.populate(["userId", "createdBy"]);
        return existing;
      }

      const updatedEntry = await DailyWorkEntry.findOneAndUpdate(
        { _id: existing._id, adminSeen: { $ne: true } },
        {
          $set: {
            adminSeen: true,
            adminSeenAt: new Date(),
          },
        },
        { returnDocument: "after" }
      )
        .populate("userId")
        .populate("createdBy");

      const targetEntry = updatedEntry || (await existing.populate(["userId", "createdBy"]));

      if (updatedEntry) {
        await publishActivityEvent({
          type: ACTIVITY_EVENT_TYPES.DAILY_WORK_SEEN,
          message: "Your daily work entry was viewed by Admin.",
          targetUserId: targetEntry.userDeleted ? null : extractId(targetEntry.userId),
          user: targetEntry.userId || null,
          task: null,
          dailyWorkEntry: targetEntry,
        });
      }

      return targetEntry;
    },

    deleteDailyWorkEntry: async (_, { id }, context) => {
      const auth = await requireAuth(context);
      assertValidObjectId(id, "id");

      const entry = await DailyWorkEntry.findById(id);
      if (!entry) {
        throw createGraphQLError("Daily work entry not found.", "NOT_FOUND");
      }

      if (
        auth.role !== "ADMIN" &&
        (entry.userDeleted || extractId(entry.userId) !== auth.userId)
      ) {
        throw createGraphQLError(
          "You are only authorized to delete your own daily work entries.",
          "FORBIDDEN"
        );
      }

      await runWithOptionalTransaction(async (session) => {
        const sessionOptions = session ? { session } : {};
        const deletedEntry = await DailyWorkEntry.findByIdAndDelete(
          entry._id,
          sessionOptions
        );
        if (!deletedEntry) {
          throw createGraphQLError("Daily work entry not found.", "NOT_FOUND");
        }

        await removeLinksForDailyWork(entry._id, session);
      });

      return true;
    },

    createNote: async (_, { input }, context) => {
      const auth = await requireAuth(context);
      if (!input || typeof input !== "object") {
        throw createGraphQLError("Note input is required.", "BAD_USER_INPUT");
      }

      const title =
        typeof input.title === "string" ? input.title.trim() : "";
      const content =
        typeof input.content === "string" ? input.content : "";

      if (!title && !content.trim()) {
        throw createGraphQLError(
          "Please provide a note title or content.",
          "BAD_USER_INPUT"
        );
      }

      const color = normalizeNoteColor(input.color);
      const labels = sanitizeNoteLabels(input.labels);
      const isPinned = Boolean(input.isPinned);

      if (input.linkedItems !== undefined) {
        await validateAuthorizedLinkedItems(input.linkedItems, auth);
      } else if (input.taskIds !== undefined) {
        await validateAuthorizedTaskIds(input.taskIds, auth);
      }

      return runWithOptionalTransaction(async (session) => {
        const created = await Note.create(
          [
            {
              userId: auth.userId,
              title,
              content,
              color,
              isPinned,
              isArchived: false,
              labels,
            },
          ],
          session ? { session } : undefined
        );
        const note = Array.isArray(created) ? created[0] : created;

        if (Array.isArray(input.linkedItems) && input.linkedItems.length > 0) {
          await syncNoteLinkedEntities({
            noteId: note._id,
            linkedItems: input.linkedItems,
            auth,
            session,
          });
        } else if (Array.isArray(input.taskIds) && input.taskIds.length > 0) {
          await syncNoteTaskLinks({
            noteId: note._id,
            taskIds: input.taskIds,
            auth,
            session,
          });
        }

        return note;
      });
    },

    updateNote: async (_, { noteId, input }, context) => {
      const auth = await requireAuth(context);
      if (!input || typeof input !== "object") {
        throw createGraphQLError(
          "Note update input is required.",
          "BAD_USER_INPUT"
        );
      }

      const note = await findOwnedNoteOrThrow(noteId, auth.userId);

      const nextTitle =
        input.title !== undefined
          ? typeof input.title === "string"
            ? input.title.trim()
            : ""
          : note.title;
      const nextContent =
        input.content !== undefined
          ? typeof input.content === "string"
            ? input.content
            : ""
          : note.content;

      if (!nextTitle && !nextContent.trim()) {
        throw createGraphQLError(
          "Note must have a title or content.",
          "BAD_USER_INPUT"
        );
      }

      if (input.linkedItems !== undefined) {
        await validateAuthorizedLinkedItems(input.linkedItems, auth);
      } else if (input.taskIds !== undefined) {
        await validateAuthorizedTaskIds(input.taskIds, auth);
      }

      note.title = nextTitle;
      note.content = nextContent;

      if (input.color !== undefined) {
        note.color = normalizeNoteColor(input.color);
      }
      if (input.isPinned !== undefined) {
        note.isPinned = Boolean(input.isPinned);
      }
      if (input.isArchived !== undefined) {
        note.isArchived = Boolean(input.isArchived);
        if (note.isArchived) {
          note.isPinned = false;
          note.isFloating = false;
        }
      }
      if (input.labels !== undefined) {
        note.labels = sanitizeNoteLabels(input.labels);
      }

      return runWithOptionalTransaction(async (session) => {
        await note.save(session ? { session } : undefined);

        if (input.linkedItems !== undefined) {
          await syncNoteLinkedEntities({
            noteId: note._id,
            linkedItems: input.linkedItems,
            auth,
            session,
          });
        } else if (input.taskIds !== undefined) {
          await syncNoteTaskLinks({
            noteId: note._id,
            taskIds: input.taskIds,
            auth,
            session,
          });
        }

        return note;
      });
    },

    deleteNote: async (_, { noteId }, context) => {
      const auth = await requireAuth(context);
      assertValidObjectId(noteId, "noteId");

      await runWithOptionalTransaction(async (session) => {
        const sessionOptions = session ? { session } : {};
        const deletedNote = await Note.findOneAndDelete(
          {
            _id: noteId,
            userId: auth.userId,
          },
          sessionOptions
        );

        if (!deletedNote) {
          throw createGraphQLError("Note not found.", "NOT_FOUND");
        }

        await removeLinksForNote(deletedNote._id, auth.userId, session);
      });

      return true;
    },

    togglePinNote: async (_, { noteId }, context) => {
      const auth = await requireAuth(context);
      const note = await findOwnedNoteOrThrow(noteId, auth.userId);

      note.isPinned = !note.isPinned;
      await note.save();
      return note;
    },

    archiveNote: async (_, { noteId }, context) => {
      const auth = await requireAuth(context);
      const note = await findOwnedNoteOrThrow(noteId, auth.userId);

      note.isArchived = true;
      note.isPinned = false;
      note.isFloating = false;
      await note.save();
      return note;
    },

    restoreNote: async (_, { noteId }, context) => {
      const auth = await requireAuth(context);
      const note = await findOwnedNoteOrThrow(noteId, auth.userId);

      note.isArchived = false;
      await note.save();
      return note;
    },

    updateFloatingNoteState: async (_, { noteId, input }, context) => {
      const auth = await requireAuth(context);
      if (!input || typeof input !== "object") {
        throw createGraphQLError(
          "Floating note state input is required.",
          "BAD_USER_INPUT"
        );
      }

      const note = await findOwnedNoteOrThrow(noteId, auth.userId);

      if (input.isFloating === true && note.isArchived) {
        throw createGraphQLError(
          "Archived notes must be restored before floating globally.",
          "BAD_USER_INPUT"
        );
      }

      if (input.isFloating !== undefined) {
        note.isFloating = Boolean(input.isFloating);
      }
      if (input.isMinimized !== undefined) {
        note.isMinimized = Boolean(input.isMinimized);
      }

      if (input.floatingX !== undefined && input.floatingX !== null) {
        const nextX = Number(input.floatingX);
        if (!Number.isFinite(nextX)) {
          throw createGraphQLError(
            "floatingX must be a finite number.",
            "BAD_USER_INPUT"
          );
        }
        note.floatingX = Math.max(0, Math.round(nextX));
      }

      if (input.floatingY !== undefined && input.floatingY !== null) {
        const nextY = Number(input.floatingY);
        if (!Number.isFinite(nextY)) {
          throw createGraphQLError(
            "floatingY must be a finite number.",
            "BAD_USER_INPUT"
          );
        }
        note.floatingY = Math.max(0, Math.round(nextY));
      }

      if (input.floatingZIndex !== undefined && input.floatingZIndex !== null) {
        const nextZ = Number(input.floatingZIndex);
        if (!Number.isFinite(nextZ)) {
          throw createGraphQLError(
            "floatingZIndex must be a finite number.",
            "BAD_USER_INPUT"
          );
        }
        note.floatingZIndex = Math.max(1, Math.min(100000, Math.round(nextZ)));
      }

      await note.save();
      return note;
    },

    linkNoteToTask: async (_, { noteId, taskId }, context) => {
      const auth = await requireAuth(context);
      await linkNoteToTask({ noteId, taskId, auth });
      return true;
    },

    unlinkNoteFromTask: async (_, { noteId, taskId }, context) => {
      const auth = await requireAuth(context);
      return unlinkNoteFromTask({ noteId, taskId, auth });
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

    dailyWorkEntryCreated: {
      subscribe: async (_, __, context) => {
        const auth = await requireAuth(context);
        return createAuthorizedDailyWorkStream({
          auth,
          verifyActiveSession: () => requireAuth(context),
        });
      },
    },

    taskCreated: {
      subscribe: async (_, __, context) => {
        const auth = await requireAuth(context);
        return createAuthorizedTaskCreatedStream({
          auth,
          verifyActiveSession: () => requireAuth(context),
        });
      },
    },

    taskStatusUpdated: {
      subscribe: async (_, __, context) => {
        const auth = await requireAuth(context);
        return createAuthorizedTaskStatusUpdatedStream({
          auth,
          verifyActiveSession: () => requireAuth(context),
        });
      },
    },
  },

  User: {
    id: (parent) => parent.id || parent._id?.toString(),
    avatarId: (parent) => resolveAvatarId(parent.avatarId),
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
    createdBy: async (parent) =>
      resolveUserReference(
        parent.createdBy,
        parent.createdByDeleted,
        parent.createdAt
      ),
    assignedTo: async (parent) =>
      resolveUserReference(
        parent.assignedTo,
        parent.assignedToDeleted,
        parent.createdAt
      ),
  },

  DailyWorkEntry: {
    id: (parent) => parent.id || parent._id?.toString(),
    adminSeen: (parent) => Boolean(parent.adminSeen),
    adminSeenAt: (parent) => parent.adminSeenAt || null,
    user: async (parent) =>
      resolveUserReference(
        parent.userId,
        parent.userDeleted,
        parent.createdAt
      ),
    createdBy: async (parent) =>
      resolveUserReference(
        parent.createdBy,
        parent.createdByDeleted,
        parent.createdAt
      ),
  },

  TaskSummary: {
    id: (parent) => parent.id || parent._id?.toString(),
  },

  Note: {
    id: (parent) => parent.id || parent._id?.toString(),
    userId: (parent) => extractId(parent.userId),
    isFloating: (parent) => Boolean(parent.isFloating),
    floatingX: (parent) =>
      typeof parent.floatingX === "number" && Number.isFinite(parent.floatingX)
        ? parent.floatingX
        : null,
    floatingY: (parent) =>
      typeof parent.floatingY === "number" && Number.isFinite(parent.floatingY)
        ? parent.floatingY
        : null,
    floatingZIndex: (parent) =>
      typeof parent.floatingZIndex === "number" &&
      Number.isFinite(parent.floatingZIndex)
        ? parent.floatingZIndex
        : 1,
    isMinimized: (parent) => Boolean(parent.isMinimized),
    linkedTasks: async (parent, _, context) => {
      if (Array.isArray(parent.linkedTasks)) {
        return parent.linkedTasks;
      }
      const auth = await requireAuth(context);
      const noteId = parent.id || parent._id?.toString();
      if (!noteId) {
        return [];
      }
      return getLinkedTasksByNote(noteId, auth);
    },
    linkedEntities: async (parent, _, context) => {
      if (Array.isArray(parent.linkedEntities)) {
        return parent.linkedEntities;
      }
      const auth = await requireAuth(context);
      const noteId = parent.id || parent._id?.toString();
      if (!noteId) {
        return [];
      }
      return getLinkedEntitiesByNote(noteId, auth);
    },
    createdAt: (parent) =>
      parent.createdAt ? new Date(parent.createdAt).toISOString() : null,
    updatedAt: (parent) =>
      parent.updatedAt ? new Date(parent.updatedAt).toISOString() : null,
  },
};

module.exports = resolvers;
