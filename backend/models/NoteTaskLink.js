const mongoose = require("mongoose");

const LINKED_ENTITY_TYPES = ["TASK", "DAILY_WORK"];

const noteTaskLinkSchema = new mongoose.Schema(
  {
    noteId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Note",
      required: true,
    },
    linkedEntityType: {
      type: String,
      enum: LINKED_ENTITY_TYPES,
      required: true,
    },
    linkedEntityId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    linkedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    linkedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: false,
  }
);

noteTaskLinkSchema.index(
  { noteId: 1, linkedEntityType: 1, linkedEntityId: 1 },
  { unique: true }
);
noteTaskLinkSchema.index({ linkedEntityType: 1, linkedEntityId: 1, linkedBy: 1 });
noteTaskLinkSchema.index({ noteId: 1, linkedBy: 1 });

const NoteTaskLink = mongoose.model("NoteTaskLink", noteTaskLinkSchema);

/**
 * Safely migrates legacy task-only links ({ noteId, taskId }) into the unified
 * ({ noteId, linkedEntityType, linkedEntityId }) format without losing existing links,
 * and drops the superseded noteId_1_taskId_1 unique index if present.
 */
const migrateLegacyNoteTaskLinks = async () => {
  const collection = NoteTaskLink.collection;

  let existingIndexes = [];
  try {
    existingIndexes = await collection.indexes();
  } catch (error) {
    // Collection may not exist yet on a fresh database.
    if (error?.codeName === "NamespaceNotFound" || error?.code === 26) {
      await NoteTaskLink.syncIndexes();
      return 0;
    }
    throw error;
  }

  const legacyDocs = await collection
    .find({
      taskId: { $exists: true, $ne: null },
      linkedEntityId: { $exists: false },
    })
    .toArray();

  let migratedCount = 0;
  if (legacyDocs.length > 0) {
    const bulkOps = [];
    for (const doc of legacyDocs) {
      const duplicateUnified = await collection.findOne({
        noteId: doc.noteId,
        linkedEntityType: "TASK",
        linkedEntityId: doc.taskId,
      });

      if (duplicateUnified) {
        bulkOps.push({
          deleteOne: { filter: { _id: doc._id } },
        });
      } else {
        // Set unified fields before dropping legacy index/field to preserve zero-downtime data integrity.
        bulkOps.push({
          updateOne: {
            filter: { _id: doc._id },
            update: {
              $set: {
                linkedEntityType: "TASK",
                linkedEntityId: doc.taskId,
              },
            },
          },
        });
      }
    }

    if (bulkOps.length > 0) {
      const result = await collection.bulkWrite(bulkOps, { ordered: false });
      migratedCount = (result.modifiedCount || 0) + (result.deletedCount || 0);
    }
  }

  // Drop superseded legacy taskId indexes before removing legacy taskId fields.
  for (const legacyIndexName of ["noteId_1_taskId_1", "taskId_1_linkedBy_1"]) {
    if (existingIndexes.some((idx) => idx.name === legacyIndexName)) {
      await collection.dropIndex(legacyIndexName);
    }
  }

  await collection.updateMany(
    { taskId: { $exists: true }, linkedEntityId: { $exists: true } },
    { $unset: { taskId: "" } }
  );

  await NoteTaskLink.syncIndexes();
  return migratedCount;
};

NoteTaskLink.LINKED_ENTITY_TYPES = LINKED_ENTITY_TYPES;
NoteTaskLink.migrateLegacyNoteTaskLinks = migrateLegacyNoteTaskLinks;

module.exports = NoteTaskLink;
