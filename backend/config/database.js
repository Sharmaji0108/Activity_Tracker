
const mongoose = require("mongoose");

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!global.__activityTrackerMongoPromise) {
    global.__activityTrackerMongoPromise = mongoose
      .connect(process.env.MONGODB_URI, {
        serverSelectionTimeoutMS: 10000,
      })
      .then((conn) => {
        console.log("MongoDB connected successfully");
        console.log(`Database Name: ${mongoose.connection.name}`);
        return conn;
      })
      .catch((error) => {
        global.__activityTrackerMongoPromise = null;
        console.error("MongoDB connection failed:", error.message);
        throw error;
      });
  }

  return global.__activityTrackerMongoPromise;
};

module.exports = connectDB;
