const mongoose = require("mongoose");
const {
  DEFAULT_AVATAR_ID,
  isValidStoredAvatarId,
} = require("../constants/avatarCatalog");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      select: false,
    },
    role: {
      type: String,
      enum: ["ADMIN", "END_USER"],
      required: [true, "Role is required"],
      default: "END_USER",
    },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
    },
    avatarId: {
      type: String,
      trim: true,
      default: DEFAULT_AVATAR_ID,
      validate: {
        validator: (value) => isValidStoredAvatarId(value),
        message: "Invalid avatarId.",
      },
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index({ role: 1 });
userSchema.index({ status: 1 });

const User = mongoose.model("User", userSchema);

/**
 * Safely assigns the permanent default avatarId to existing users who lack one,
 * without ever overwriting existing valid avatarId selections.
 */
const backfillMissingAvatarIds = async () => {
  const result = await User.updateMany(
    {
      $or: [
        { avatarId: { $exists: false } },
        { avatarId: null },
        { avatarId: "" },
      ],
    },
    {
      $set: { avatarId: DEFAULT_AVATAR_ID },
    }
  );
  return result.modifiedCount || 0;
};

User.backfillMissingAvatarIds = backfillMissingAvatarIds;

module.exports = User;
