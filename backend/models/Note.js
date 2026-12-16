const mongoose = require("mongoose");

const NOTE_COLORS = [
  "#ffffff", // White
  "#fef9c3", // Light yellow
  "#dcfce7", // Light green
  "#dbeafe", // Light blue
  "#fce7f3", // Light pink
  "#f3e8ff", // Light purple
];

const noteSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User ID is required"],
    },
    title: {
      type: String,
      trim: true,
      default: "",
      maxlength: [200, "Note title cannot exceed 200 characters"],
    },
    content: {
      type: String,
      default: "",
      maxlength: [10000, "Note content cannot exceed 10000 characters"],
    },
    color: {
      type: String,
      enum: NOTE_COLORS,
      default: "#ffffff",
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
    labels: {
      type: [String],
      default: [],
    },
    isFloating: {
      type: Boolean,
      default: false,
    },
    floatingX: {
      type: Number,
      default: null,
    },
    floatingY: {
      type: Number,
      default: null,
    },
    floatingZIndex: {
      type: Number,
      default: 1,
    },
    isMinimized: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

noteSchema.index({ userId: 1, isArchived: 1, isPinned: -1, updatedAt: -1 });
noteSchema.index({ userId: 1, isFloating: 1, isArchived: 1, floatingZIndex: 1 });
noteSchema.index({ userId: 1, labels: 1 });
noteSchema.index({ userId: 1, title: "text", content: "text" });

module.exports = mongoose.model("Note", noteSchema);
module.exports.NOTE_COLORS = NOTE_COLORS;
