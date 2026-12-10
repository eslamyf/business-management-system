const env = require("./config/env");
const { connectDB, disconnectDB } = require("./config/db");
const createApp = require("./app");

async function connectWithRetry(retries = 3, delayMs = 2000) {
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await connectDB();
      return;
    } catch (error) {
      if (attempt === retries) {
        throw error;
      }
      console.warn(
        `MongoDB connection attempt ${attempt}/${retries} failed (${error.message}). Retrying in ${delayMs / 1000}s...`,
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

async function start() {
  await connectWithRetry();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`NEXORA API running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  async function shutdown(signal) {
    console.log(`Received ${signal}. Shutting down gracefully...`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  }

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

start().catch((error) => {
  console.error("Failed to start NEXORA backend:", error);
  process.exit(1);
});
