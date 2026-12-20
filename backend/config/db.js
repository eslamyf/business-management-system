const mongoose = require("mongoose");
const env = require("./env");

let connectionPromise = null;

async function connectDB(uri = env.MONGODB_URI) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!connectionPromise) {
    mongoose.set("strictQuery", true);

    const isServerless = Boolean(process.env.VERCEL);

    connectionPromise = mongoose
      .connect(uri, {
        autoIndex: env.NODE_ENV !== "production",
        serverSelectionTimeoutMS: isServerless ? 10_000 : 20_000,
        connectTimeoutMS: isServerless ? 10_000 : 20_000,
        socketTimeoutMS: 45_000,
        family: 4,
        maxPoolSize: 10,
        minPoolSize: isServerless ? 0 : 1,
        maxIdleTimeMS: 30_000,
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
