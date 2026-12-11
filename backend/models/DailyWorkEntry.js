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

module.exports = mongoose.model("DailyWorkEntry", dailyWorkEntrySchema);
