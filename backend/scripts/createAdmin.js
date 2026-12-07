const path = require("path");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const connectDB = require("../config/database");
const User = require("../models/User");

const SALT_ROUNDS = 12;

const INITIAL_ADMIN = {
  name: "System Administrator",
  email: "admin@activitytracker.com",
  password: process.env.ADMIN_SEED_PASSWORD || "Admin@12345",
  role: "ADMIN",
  status: "ACTIVE",
  createdBy: null,
};

const createAdmin = async () => {
  try {
    await connectDB();

    const normalizedEmail = INITIAL_ADMIN.email.trim().toLowerCase();
    const existingAdmin = await User.findOne({ email: normalizedEmail });

    if (existingAdmin) {
      console.log("Admin account already exists!");
      return;
    }

    const hashedPassword = await bcrypt.hash(
      INITIAL_ADMIN.password,
      SALT_ROUNDS
    );

    await User.create({
      name: INITIAL_ADMIN.name,
      email: normalizedEmail,
      password: hashedPassword,
      role: INITIAL_ADMIN.role,
      status: INITIAL_ADMIN.status,
      createdBy: INITIAL_ADMIN.createdBy,
    });

    console.log("Admin account created successfully!");
  } catch (error) {
    console.error("Failed to create initial admin account:", error.message);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
};

createAdmin();
