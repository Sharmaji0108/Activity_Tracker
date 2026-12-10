const mongoose = require("mongoose");
const { GraphQLError } = require("graphql");
const Task = require("../models/Task");
const DailyWorkEntry = require("../models/DailyWorkEntry");
const Note = require("../models/Note");
const NoteTaskLink = require("../models/NoteTaskLink");

const MAX_SEARCH_LIMIT = 10;
const MAX_ENTITY_LINKS_PER_OPERATION = 50;

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const assertValidObjectId = (id, label = "ID") => {
  if (!id || typeof id !== "string" || !mongoose.Types.ObjectId.isValid(id)) {
    throw new GraphQLError(`Invalid ${label}.`, {
      extensions: { code: "BAD_USER_INPUT" },
    });
  }
};

/**
 * Mirrors the application's authoritative task visibility rules:
 * - ADMIN can access all tasks.
 * - END_USER can access tasks assigned to their account.
 */
const buildTaskAccessFilter = (auth) => {
  if (auth.role === "ADMIN") {
    return {};
  }
  return { assignedTo: auth.userId };
};

/**
 * Mirrors the application's authoritative daily work visibility rules:
 * - ADMIN can access all daily work entries.
 * - END_USER can access only their own daily work entries.
 */
const buildDailyWorkAccessFilter = (auth) => {
  if (auth.role === "ADMIN") {
    return {};
  }
  return { userId: auth.userId, userDeleted: { $ne: true } };
};

const canAccessTaskDoc = (taskDoc, auth) => {
  if (!taskDoc) {
    return false;
  }
  if (auth.role === "ADMIN") {
    return true;
  }
  return taskDoc.assignedTo && taskDoc.assignedTo.toString() === auth.userId;
};

const assertUserCanAccessTask = async (taskId, auth, session = null) => {
  assertValidObjectId(taskId, "task ID");
  const query = Task.findById(taskId);
  if (session) {
    query.session(session);
  }
  const task = await query;

  if (!task) {
    throw new GraphQLError("Task not found.", {
      extensions: { code: "NOT_FOUND" },
    });
  }

  if (!canAccessTaskDoc(task, auth)) {
    throw new GraphQLError("Access denied. You do not have permission to access this task.", {
      extensions: { code: "FORBIDDEN" },
    });
  }

  return task;
};

const canAccessDailyWorkDoc = (entryDoc, auth) => {
  if (!entryDoc) {
    return false;
  }
  if (auth.role === "ADMIN") {
    return true;
  }
  return (
    !entryDoc.userDeleted &&
    Boolean(entryDoc.userId) &&
    entryDoc.userId.toString() === auth.userId
  );
};

const assertUserCanAccessDailyWork = async (entryId, auth, session = null) => {
  assertValidObjectId(entryId, "daily work ID");
  const query = DailyWorkEntry.findById(entryId);
  if (session) {
    query.session(session);
  }
  const entry = await query;

  if (!entry) {
    throw new GraphQLError("Daily work entry not found.", {
      extensions: { code: "NOT_FOUND" },
    });
  }

  if (!canAccessDailyWorkDoc(entry, auth)) {
    throw new GraphQLError(
      "Access denied. You do not have permission to access this daily work entry.",
      { extensions: { code: "FORBIDDEN" } }
    );
  }

  return entry;
};

const assertUserOwnsNote = async (noteId, auth, session = null) => {
  assertValidObjectId(noteId, "note ID");
  const query = Note.findOne({ _id: noteId, userId: auth.userId });
  if (session) {
    query.session(session);
  }
  const note = await query;

  if (!note) {
    throw new GraphQLError("Note not found or access denied.", {
      extensions: { code: "NOT_FOUND" },
    });
  }

  return note;
};

const normalizeUniqueObjectIds = (ids, label = "ID") => {
  if (!Array.isArray(ids)) {
    return [];
  }
  const seen = new Set();
  const normalized = [];
  for (const rawId of ids) {
    const id = typeof rawId === "string" ? rawId.trim() : "";
    assertValidObjectId(id, label);
    if (!seen.has(id)) {
      seen.add(id);
      normalized.push(id);
    }
  }
  if (normalized.length > MAX_ENTITY_LINKS_PER_OPERATION) {
    throw new GraphQLError(
      `Cannot link more than ${MAX_ENTITY_LINKS_PER_OPERATION} items in a single request.`,
      { extensions: { code: "BAD_USER_INPUT" } }
    );
  }
  return normalized;
};

const normalizeUniqueLinkedItems = (items) => {
  if (!Array.isArray(items)) {
    return [];
  }
  const seen = new Set();
  const normalized = [];

  for (const item of items) {
    if (!item || typeof item !== "object") {
      throw new GraphQLError("Invalid linked item payload.", {
        extensions: { code: "BAD_USER_INPUT" },
      });
    }
    const entityType = item.entityType;
    if (!NoteTaskLink.LINKED_ENTITY_TYPES.includes(entityType)) {
      throw new GraphQLError(`Invalid linked entity type: ${entityType}.`, {
        extensions: { code: "BAD_USER_INPUT" },
      });
    }
    const entityId = typeof item.entityId === "string" ? item.entityId.trim() : "";
    assertValidObjectId(entityId, `${entityType} ID`);

    const compositeKey = `${entityType}:${entityId}`;
    if (!seen.has(compositeKey)) {
      seen.add(compositeKey);
      normalized.push({ entityType, entityId });
    }
  }

  if (normalized.length > MAX_ENTITY_LINKS_PER_OPERATION) {
    throw new GraphQLError(
      `Cannot link more than ${MAX_ENTITY_LINKS_PER_OPERATION} items in a single request.`,
      { extensions: { code: "BAD_USER_INPUT" } }
    );
  }

  return normalized;
};

/**
 * Generic batch verifier ensuring every referenced entity exists and is authorized.
 */
const validateAuthorizedEntityIds = async ({
  ids,
  Model,
  accessFilter,
  entityLabel,
  session = null,
}) => {
  const uniqueIds = normalizeUniqueObjectIds(ids, `${entityLabel} ID`);
  if (!uniqueIds.length) {
    return [];
  }

  const query = Model.find({
    _id: { $in: uniqueIds },
    ...accessFilter,
  }).select("_id");

  if (session) {
    query.session(session);
  }

  const accessibleDocs = await query;
  const accessibleSet = new Set(accessibleDocs.map((doc) => doc._id.toString()));
  const unauthorizedOrMissing = uniqueIds.filter((id) => !accessibleSet.has(id));

  if (unauthorizedOrMissing.length > 0) {
    const existingCountQuery = Model.countDocuments({
      _id: { $in: unauthorizedOrMissing },
    });
    if (session) {
      existingCountQuery.session(session);
    }
    const existingCount = await existingCountQuery;
    if (existingCount === 0) {
      throw new GraphQLError(`One or more selected ${entityLabel}s were not found.`, {
        extensions: { code: "NOT_FOUND" },
      });
    }
    throw new GraphQLError(
      `Access denied. You cannot link one or more selected ${entityLabel}s.`,
      { extensions: { code: "FORBIDDEN" } }
    );
  }

  return uniqueIds;
};

const validateAuthorizedTaskIds = (taskIds, auth, session = null) =>
  validateAuthorizedEntityIds({
    ids: taskIds,
    Model: Task,
    accessFilter: buildTaskAccessFilter(auth),
    entityLabel: "task",
    session,
  });

const validateAuthorizedDailyWorkIds = (entryIds, auth, session = null) =>
  validateAuthorizedEntityIds({
    ids: entryIds,
    Model: DailyWorkEntry,
    accessFilter: buildDailyWorkAccessFilter(auth),
    entityLabel: "daily work entry",
    session,
  });

const validateAuthorizedLinkedItems = async (linkedItems, auth, session = null) => {
  const normalized = normalizeUniqueLinkedItems(linkedItems);
  const taskIds = normalized
    .filter((item) => item.entityType === "TASK")
    .map((item) => item.entityId);
  const dailyWorkIds = normalized
    .filter((item) => item.entityType === "DAILY_WORK")
    .map((item) => item.entityId);

  if (taskIds.length > 0) {
    await validateAuthorizedTaskIds(taskIds, auth, session);
  }
  if (dailyWorkIds.length > 0) {
    await validateAuthorizedDailyWorkIds(dailyWorkIds, auth, session);
  }

  return normalized;
};

/**
 * Searches authorized tasks strictly by title using prefix-indexed lookup first,
 * filling remaining slots (up to 10) with partial title matches when needed.
 */
const searchAuthorizedTasks = async (rawSearch, auth) => {
  const trimmed = typeof rawSearch === "string" ? rawSearch.trim() : "";
  if (!trimmed) {
    throw new GraphQLError("Search query cannot be empty.", {
      extensions: { code: "BAD_USER_INPUT" },
    });
  }

  const normalized = trimmed.toLowerCase();
  const escaped = escapeRegex(normalized);
  const accessFilter = buildTaskAccessFilter(auth);

  const prefixRegex = new RegExp(`^${escaped}`);
  const prefixMatches = await Task.find({
    ...accessFilter,
    titleNormalized: prefixRegex,
  })
    .select("_id title status deadline titleNormalized updatedAt")
    .sort({ titleNormalized: 1, updatedAt: -1 })
    .limit(MAX_SEARCH_LIMIT)
    .lean();

  if (prefixMatches.length >= MAX_SEARCH_LIMIT) {
    return prefixMatches;
  }

  const remaining = MAX_SEARCH_LIMIT - prefixMatches.length;
  const excludeIds = prefixMatches.map((task) => task._id);
  const substringRegex = new RegExp(escaped);

  const partialMatches = await Task.find({
    ...accessFilter,
    ...(excludeIds.length > 0 ? { _id: { $nin: excludeIds } } : {}),
    $or: [
      { titleNormalized: substringRegex },
      { title: new RegExp(escapeRegex(trimmed), "i") },
    ],
  })
    .select("_id title status deadline titleNormalized updatedAt")
    .sort({ titleNormalized: 1, updatedAt: -1 })
    .limit(remaining)
    .lean();

  return [...prefixMatches, ...partialMatches];
};

const searchAuthorizedDailyWork = async (rawSearch, auth, limit = MAX_SEARCH_LIMIT) => {
  const trimmed = typeof rawSearch === "string" ? rawSearch.trim() : "";
  if (!trimmed) {
    return [];
  }

  const escaped = escapeRegex(trimmed);
  const regex = new RegExp(escaped, "i");

  return DailyWorkEntry.find({
    ...buildDailyWorkAccessFilter(auth),
    description: regex,
  })
    .select("_id description workDate taskId createdAt")
    .populate({ path: "taskId", select: "status" })
    .sort({ workDate: -1, createdAt: -1 })
    .limit(limit)
    .lean();
};

const mapTaskToLinkedItem = (task) => ({
  id: task._id.toString(),
  entityType: "TASK",
  title: task.title,
  status: task.status || null,
  date: task.deadline || null,
});

const mapDailyWorkToLinkedItem = (entry) => ({
  id: entry._id.toString(),
  entityType: "DAILY_WORK",
  title: entry.description,
  status:
    entry.taskId && typeof entry.taskId === "object" && entry.taskId.status
      ? entry.taskId.status
      : null,
  date: entry.workDate || null,
});

const balanceSearchResults = (taskItems, workItems, limit = MAX_SEARCH_LIMIT) => {
  const half = Math.floor(limit / 2);
  const taskTake = Math.min(taskItems.length, Math.max(half, limit - workItems.length));
  const workTake = Math.min(workItems.length, limit - taskTake);
  return [...taskItems.slice(0, taskTake), ...workItems.slice(0, workTake)];
};

/**
 * Searches both Tasks and Daily Work collections using authorization filters
 * and returns up to 10 unified results.
 */
const searchAuthorizedLinkedItems = async (rawSearch, auth) => {
  const trimmed = typeof rawSearch === "string" ? rawSearch.trim() : "";
  if (!trimmed) {
    throw new GraphQLError("Search query cannot be empty.", {
      extensions: { code: "BAD_USER_INPUT" },
    });
  }

  const [tasks, entries] = await Promise.all([
    searchAuthorizedTasks(trimmed, auth),
    searchAuthorizedDailyWork(trimmed, auth, MAX_SEARCH_LIMIT),
  ]);

  const mappedTasks = tasks.map(mapTaskToLinkedItem);
  const mappedWork = entries.map(mapDailyWorkToLinkedItem);

  return balanceSearchResults(mappedTasks, mappedWork, MAX_SEARCH_LIMIT);
};

/**
 * Synchronizes both TASK and DAILY_WORK links for a note cleanly,
 * preserving unchanged rows and removing/inserting only explicit diffs.
 */
const syncNoteLinkedEntities = async ({ noteId, linkedItems, auth, session = null }) => {
  const uniqueItems = await validateAuthorizedLinkedItems(linkedItems, auth, session);

  const existingQuery = NoteTaskLink.find({
    noteId,
    linkedBy: auth.userId,
  }).select("linkedEntityType linkedEntityId");
  if (session) {
    existingQuery.session(session);
  }
  const existingLinks = await existingQuery;

  const existingKeySet = new Set(
    existingLinks.map(
      (link) => `${link.linkedEntityType}:${link.linkedEntityId.toString()}`
    )
  );
  const targetKeySet = new Set(
    uniqueItems.map((item) => `${item.entityType}:${item.entityId}`)
  );

  const linkIdsToRemove = existingLinks
    .filter(
      (link) =>
        !targetKeySet.has(`${link.linkedEntityType}:${link.linkedEntityId.toString()}`)
    )
    .map((link) => link._id);

  const itemsToInsert = uniqueItems.filter(
    (item) => !existingKeySet.has(`${item.entityType}:${item.entityId}`)
  );

  if (linkIdsToRemove.length > 0) {
    const deleteOptions = session ? { session } : undefined;
    await NoteTaskLink.deleteMany({ _id: { $in: linkIdsToRemove } }, deleteOptions);
  }

  if (itemsToInsert.length > 0) {
    const now = new Date();
    const docs = itemsToInsert.map((item) => ({
      noteId,
      linkedEntityType: item.entityType,
      linkedEntityId: item.entityId,
      linkedBy: auth.userId,
      linkedAt: now,
    }));
    const insertOptions = session ? { session, ordered: false } : { ordered: false };
    try {
      await NoteTaskLink.insertMany(docs, insertOptions);
    } catch (error) {
      if (error.code !== 11000) {
        throw error;
      }
    }
  }
};

/**
 * Synchronizes only TASK links (used when taskIds-only callers update links)
 * without disturbing existing DAILY_WORK links on the note.
 */
const syncNoteTaskLinks = async ({ noteId, taskIds, auth, session = null }) => {
  const uniqueTaskIds = await validateAuthorizedTaskIds(taskIds, auth, session);

  const existingQuery = NoteTaskLink.find({
    noteId,
    linkedBy: auth.userId,
    linkedEntityType: "TASK",
  }).select("linkedEntityId");
  if (session) {
    existingQuery.session(session);
  }
  const existingLinks = await existingQuery;
  const existingTaskSet = new Set(
    existingLinks.map((link) => link.linkedEntityId.toString())
  );
  const targetTaskSet = new Set(uniqueTaskIds);

  const toRemove = existingLinks
    .filter((link) => !targetTaskSet.has(link.linkedEntityId.toString()))
    .map((link) => link.linkedEntityId);

  const toInsert = uniqueTaskIds.filter((taskId) => !existingTaskSet.has(taskId));

  if (toRemove.length > 0) {
    const deleteOptions = session ? { session } : undefined;
    await NoteTaskLink.deleteMany(
      {
        noteId,
        linkedBy: auth.userId,
        linkedEntityType: "TASK",
        linkedEntityId: { $in: toRemove },
      },
      deleteOptions
    );
  }

  if (toInsert.length > 0) {
    const now = new Date();
    const docs = toInsert.map((taskId) => ({
      noteId,
      linkedEntityType: "TASK",
      linkedEntityId: taskId,
      linkedBy: auth.userId,
      linkedAt: now,
    }));
    const insertOptions = session ? { session, ordered: false } : { ordered: false };
    try {
      await NoteTaskLink.insertMany(docs, insertOptions);
    } catch (error) {
      if (error.code !== 11000) {
        throw error;
      }
    }
  }
};

const linkNoteToTask = async ({ noteId, taskId, auth }) => {
  await assertUserOwnsNote(noteId, auth);
  await assertUserCanAccessTask(taskId, auth);

  const existing = await NoteTaskLink.findOne({
    noteId,
    linkedEntityType: "TASK",
    linkedEntityId: taskId,
  });
  if (existing) {
    return existing;
  }

  try {
    return await NoteTaskLink.create({
      noteId,
      linkedEntityType: "TASK",
      linkedEntityId: taskId,
      linkedBy: auth.userId,
      linkedAt: new Date(),
    });
  } catch (error) {
    if (error.code === 11000) {
      return NoteTaskLink.findOne({
        noteId,
        linkedEntityType: "TASK",
        linkedEntityId: taskId,
      });
    }
    throw error;
  }
};

const unlinkNoteFromTask = async ({ noteId, taskId, auth }) => {
  await assertUserOwnsNote(noteId, auth);
  await assertUserCanAccessTask(taskId, auth);

  await NoteTaskLink.deleteOne({
    noteId,
    linkedEntityType: "TASK",
    linkedEntityId: taskId,
    linkedBy: auth.userId,
  });

  return true;
};

const getNotesByLinkedEntity = async (entityType, entityId, auth) => {
  if (!NoteTaskLink.LINKED_ENTITY_TYPES.includes(entityType)) {
    throw new GraphQLError(`Invalid linked entity type: ${entityType}.`, {
      extensions: { code: "BAD_USER_INPUT" },
    });
  }

  if (entityType === "TASK") {
    await assertUserCanAccessTask(entityId, auth);
  } else {
    await assertUserCanAccessDailyWork(entityId, auth);
  }

  const links = await NoteTaskLink.find({
    linkedEntityType: entityType,
    linkedEntityId: entityId,
    linkedBy: auth.userId,
  })
    .select("noteId linkedAt")
    .sort({ linkedAt: -1 })
    .lean();

  if (!links.length) {
    return [];
  }

  const noteIds = links.map((link) => link.noteId);
  const notes = await Note.find({
    _id: { $in: noteIds },
    userId: auth.userId,
  }).lean();

  const noteMap = new Map(notes.map((n) => [n._id.toString(), n]));
  return links.map((link) => noteMap.get(link.noteId.toString())).filter(Boolean);
};

const getLinkedNotesByTask = (taskId, auth) =>
  getNotesByLinkedEntity("TASK", taskId, auth);

const getLinkedTasksByNote = async (noteId, auth) => {
  await assertUserOwnsNote(noteId, auth);

  const links = await NoteTaskLink.find({
    noteId,
    linkedBy: auth.userId,
    linkedEntityType: "TASK",
  })
    .select("linkedEntityId linkedAt")
    .sort({ linkedAt: -1 })
    .lean();

  if (!links.length) {
    return [];
  }

  const taskIds = links.map((link) => link.linkedEntityId);
  const tasks = await Task.find({
    _id: { $in: taskIds },
    ...buildTaskAccessFilter(auth),
  })
    .select("_id title status titleNormalized")
    .lean();

  const taskMap = new Map(tasks.map((t) => [t._id.toString(), t]));
  return links
    .map((link) => taskMap.get(link.linkedEntityId.toString()))
    .filter(Boolean);
};

const hydrateLinkedMaps = async (noteIds, auth) => {
  const tasksByNoteMap = new Map();
  const entitiesByNoteMap = new Map();

  if (!noteIds || !noteIds.length) {
    return { tasksByNoteMap, entitiesByNoteMap };
  }

  const links = await NoteTaskLink.find({
    noteId: { $in: noteIds },
    linkedBy: auth.userId,
  })
    .select("noteId linkedEntityType linkedEntityId linkedAt")
    .sort({ linkedAt: -1 })
    .lean();

  if (!links.length) {
    return { tasksByNoteMap, entitiesByNoteMap };
  }

  const uniqueTaskIds = [
    ...new Set(
      links
        .filter((l) => l.linkedEntityType === "TASK")
        .map((l) => l.linkedEntityId.toString())
    ),
  ];
  const uniqueWorkIds = [
    ...new Set(
      links
        .filter((l) => l.linkedEntityType === "DAILY_WORK")
        .map((l) => l.linkedEntityId.toString())
    ),
  ];

  const [tasks, entries] = await Promise.all([
    uniqueTaskIds.length
      ? Task.find({
          _id: { $in: uniqueTaskIds },
          ...buildTaskAccessFilter(auth),
        })
          .select("_id title status deadline")
          .lean()
      : [],
    uniqueWorkIds.length
      ? DailyWorkEntry.find({
          _id: { $in: uniqueWorkIds },
          ...buildDailyWorkAccessFilter(auth),
        })
          .select("_id description workDate taskId")
          .populate({ path: "taskId", select: "status" })
          .lean()
      : [],
  ]);

  const taskMap = new Map(tasks.map((t) => [t._id.toString(), t]));
  const workMap = new Map(entries.map((e) => [e._id.toString(), e]));

  for (const link of links) {
    const noteKey = link.noteId.toString();
    const targetId = link.linkedEntityId.toString();

    if (link.linkedEntityType === "TASK") {
      const task = taskMap.get(targetId);
      if (!task) {
        continue;
      }
      if (!tasksByNoteMap.has(noteKey)) {
        tasksByNoteMap.set(noteKey, []);
      }
      tasksByNoteMap.get(noteKey).push(task);

      if (!entitiesByNoteMap.has(noteKey)) {
        entitiesByNoteMap.set(noteKey, []);
      }
      entitiesByNoteMap.get(noteKey).push(mapTaskToLinkedItem(task));
      continue;
    }

    if (link.linkedEntityType === "DAILY_WORK") {
      const entry = workMap.get(targetId);
      if (!entry) {
        continue;
      }
      if (!entitiesByNoteMap.has(noteKey)) {
        entitiesByNoteMap.set(noteKey, []);
      }
      entitiesByNoteMap.get(noteKey).push(mapDailyWorkToLinkedItem(entry));
    }
  }

  return { tasksByNoteMap, entitiesByNoteMap };
};

const getLinkedEntitiesByNote = async (noteId, auth) => {
  await assertUserOwnsNote(noteId, auth);
  const { entitiesByNoteMap } = await hydrateLinkedMaps([noteId], auth);
  return entitiesByNoteMap.get(noteId.toString()) || [];
};

const removeLinksForNote = async (noteId, userId, session = null) => {
  const options = session ? { session } : undefined;
  await NoteTaskLink.deleteMany({ noteId, linkedBy: userId }, options);
};

const removeLinksForTask = async (taskId, session = null) => {
  const options = session ? { session } : undefined;
  await NoteTaskLink.deleteMany(
    { linkedEntityType: "TASK", linkedEntityId: taskId },
    options
  );
};

const removeLinksForDailyWork = async (entryId, session = null) => {
  const options = session ? { session } : undefined;
  await NoteTaskLink.deleteMany(
    { linkedEntityType: "DAILY_WORK", linkedEntityId: entryId },
    options
  );
};

module.exports = {
  assertUserCanAccessTask,
  assertUserCanAccessDailyWork,
  assertUserOwnsNote,
  buildTaskAccessFilter,
  buildDailyWorkAccessFilter,
  validateAuthorizedTaskIds,
  validateAuthorizedDailyWorkIds,
  validateAuthorizedLinkedItems,
  searchAuthorizedTasks,
  searchAuthorizedDailyWork,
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
};
