const mongoose = require("mongoose");

const dailyWorkEntrySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User ID is required"],
    },
    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Task",
      default: null,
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
      required: [true, "Creator is required"],
    },
  },
  {
    timestamps: true,
  }
);

dailyWorkEntrySchema.index({ userId: 1, workDate: -1 });
dailyWorkEntrySchema.index({ taskId: 1 });

module.exports = mongoose.model("DailyWorkEntry", dailyWorkEntrySchema);
