const mongoose = require("mongoose");

const taskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Task title is required"],
      trim: true,
    },
    description: {
      type: String,
      required: [true, "Task description is required"],
      trim: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      required: [
        function () {
          return !this.createdByDeleted;
        },
        "Creator is required",
      ],
    },
    createdByDeleted: {
      type: Boolean,
      default: false,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      required: [
        function () {
          return !this.assignedToDeleted;
        },
        "Assignee is required",
      ],
    },
    assignedToDeleted: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ["PENDING", "IN_PROGRESS", "COMPLETED", "ON_HOLD"],
      default: "PENDING",
    },
    priority: {
      type: String,
      enum: ["LOW", "MEDIUM", "HIGH"],
      default: "MEDIUM",
    },
    deadline: {
      type: Date,
      default: null,
    },
    titleNormalized: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

const normalizeTaskTitle = (title) =>
  typeof title === "string" ? title.trim().toLowerCase() : "";

taskSchema.pre("validate", function syncNormalizedTitle() {
  if (typeof this.title === "string") {
    this.titleNormalized = normalizeTaskTitle(this.title);
  } else if (!this.titleNormalized) {
    this.titleNormalized = "";
  }
});

taskSchema.pre("findOneAndUpdate", function syncUpdatedNormalizedTitle() {
  const update = this.getUpdate();
  if (!update) {
    return;
  }

  const nextTitle =
    typeof update.title === "string"
      ? update.title
      : update.$set && typeof update.$set.title === "string"
      ? update.$set.title
      : null;

  if (nextTitle !== null) {
    if (!update.$set) {
      update.$set = {};
    }
    update.$set.titleNormalized = normalizeTaskTitle(nextTitle);
  }
});

// Compound index covers both assignedTo filtering and authorized prefix title search.
taskSchema.index({ assignedTo: 1, titleNormalized: 1 });
taskSchema.index({ titleNormalized: 1 });
taskSchema.index({ createdBy: 1 });
taskSchema.index({ status: 1 });
taskSchema.index({ createdAt: 1 });

const Task = mongoose.model("Task", taskSchema);

/**
 * Safely populates missing or stale titleNormalized values on existing Task records.
 */
const backfillTaskNormalizedTitles = async () => {
  const tasksToUpdate = await Task.find({
    $or: [
      { titleNormalized: { $exists: false } },
      { titleNormalized: null },
      { titleNormalized: "" },
    ],
  })
    .select("_id title titleNormalized")
    .lean();

  if (!tasksToUpdate.length) {
    return 0;
  }

  const operations = tasksToUpdate
    .map((task) => {
      const normalized = normalizeTaskTitle(task.title);
      if (!normalized || normalized === task.titleNormalized) {
        return null;
      }
      return {
        updateOne: {
          filter: { _id: task._id },
          update: { $set: { titleNormalized: normalized } },
        },
      };
    })
    .filter(Boolean);

  if (!operations.length) {
    return 0;
  }

  const result = await Task.bulkWrite(operations, { ordered: false });
  return result.modifiedCount || 0;
};

Task.normalizeTaskTitle = normalizeTaskTitle;
Task.backfillTaskNormalizedTitles = backfillTaskNormalizedTitles;

module.exports = Task;
