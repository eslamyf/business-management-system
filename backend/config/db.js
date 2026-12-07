const mongoose = require("mongoose");
const env = require("./env");

let connectionPromise = null;

async function connectDB(uri = env.MONGODB_URI) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!connectionPromise) {
    mongoose.set("strictQuery", true);

    connectionPromise = mongoose
      .connect(uri, {
        autoIndex: env.NODE_ENV !== "production",
        serverSelectionTimeoutMS: 8_000,
        maxPoolSize: 10,
      })
      .then((conn) => {
        if (env.NODE_ENV !== "test") {
          console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
        }
        return conn.connection;
      })
      .catch((error) => {
        connectionPromise = null;
        throw error;
      });
  }

  return connectionPromise;
}

async function disconnectDB() {
  connectionPromise = null;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

module.exports = {
  connectDB,
  disconnectDB,
};
