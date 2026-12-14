const mongoose = require("mongoose");

const dailyWorkEntrySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      required: [
        function () {
          return !this.userDeleted;
        },
        "User ID is required",
      ],
    },
    userDeleted: {
      type: Boolean,
      default: false,
    },
    description: {
      type: String,
      required: [true, "Work description is required"],
      trim: true,
    },
    descriptionNormalized: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },
    workDate: {
      type: Date,
      required: [true, "Work date is required"],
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
    adminSeen: {
      type: Boolean,
      default: false,
    },
    adminSeenAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

dailyWorkEntrySchema.index({ userId: 1, workDate: -1 });
dailyWorkEntrySchema.index({ workDate: 1 });
dailyWorkEntrySchema.index({ userId: 1, descriptionNormalized: 1 });
dailyWorkEntrySchema.index({ descriptionNormalized: 1 });

const normalizeDescription = (description) =>
  typeof description === "string" ? description.trim().toLowerCase() : "";

dailyWorkEntrySchema.pre("validate", function syncNormalizedDescription() {
  if (typeof this.description === "string") {
    this.descriptionNormalized = normalizeDescription(this.description);
  } else if (!this.descriptionNormalized) {
    this.descriptionNormalized = "";
  }
});

dailyWorkEntrySchema.pre("findOneAndUpdate", function syncUpdatedDescription() {
  const update = this.getUpdate();
  if (!update) {
    return;
  }

  const nextDescription =
    typeof update.description === "string"
      ? update.description
      : update.$set && typeof update.$set.description === "string"
      ? update.$set.description
      : null;

  if (nextDescription !== null) {
    if (!update.$set) {
      update.$set = {};
    }
    update.$set.descriptionNormalized = normalizeDescription(nextDescription);
  }
});

const DailyWorkEntry = mongoose.model("DailyWorkEntry", dailyWorkEntrySchema);

/**
 * Safely populates missing descriptionNormalized values on existing DailyWorkEntry records.
 */
const backfillNormalizedDescriptions = async () => {
  const entriesToUpdate = await DailyWorkEntry.find({
    $or: [
      { descriptionNormalized: { $exists: false } },
      { descriptionNormalized: null },
      { descriptionNormalized: "" },
    ],
  })
    .select("_id description descriptionNormalized")
    .lean();

  if (!entriesToUpdate.length) {
    return 0;
  }

  const operations = entriesToUpdate
    .map((entry) => {
      const normalized = normalizeDescription(entry.description);
      if (!normalized || normalized === entry.descriptionNormalized) {
        return null;
      }
      return {
        updateOne: {
          filter: { _id: entry._id },
          update: { $set: { descriptionNormalized: normalized } },
        },
      };
    })
    .filter(Boolean);

  if (!operations.length) {
    return 0;
  }

  const result = await DailyWorkEntry.bulkWrite(operations, { ordered: false });
  return result.modifiedCount || 0;
};

DailyWorkEntry.normalizeDescription = normalizeDescription;
DailyWorkEntry.backfillNormalizedDescriptions = backfillNormalizedDescriptions;

module.exports = DailyWorkEntry;
