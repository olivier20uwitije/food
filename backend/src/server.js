const app = require('./app');
const config = require('./config/env');
const { testConnection, pool } = require('./config/db');

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function connectWithRetry(attempts = 5, waitMs = 3000) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await testConnection();
      console.log(`[db] Connected to MySQL database "${config.db.database}".`);
      return;
    } catch (error) {
      lastError = error;
      console.error(`[db] Connection attempt ${attempt}/${attempts} failed: ${error.message}`);
      if (attempt < attempts) await delay(waitMs);
    }
  }
  throw lastError;
}

async function start() {
  try {
    await connectWithRetry();
  } catch (error) {
    console.error('[db] Could not connect to MySQL:', error.message);
    console.error('[db] Check the DB_* environment variables and that the database is reachable.');
    process.exit(1);
  }

  const server = app.listen(config.port, () => {
    console.log(`[api] UniMeal API running on port ${config.port}`);
    console.log(`[api] Allowed client origins: ${config.clientUrl}`);
    console.log(`[api] Environment: ${config.nodeEnv}`);
  });

  const shutdown = async (signal) => {
    console.log(`\n[api] ${signal} received. Shutting down...`);
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 8000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start();
