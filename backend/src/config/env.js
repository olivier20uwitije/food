const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
const { bool, buildSslOptions } = require('./ssl');

const required = ['DB_HOST', 'DB_USER', 'DB_NAME', 'JWT_SECRET', 'QR_SECRET'];

for (const key of required) {
  if (!process.env[key]) {
    // eslint-disable-next-line no-console
    console.error(`[config] Missing required environment variable: ${key}`);
    process.exit(1);
  }
}

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5000),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  db: {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME,
    ssl: buildSslOptions('DB'),
  },
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  },
  qr: {
    secret: process.env.QR_SECRET,
    ttlSeconds: Number(process.env.QR_TOKEN_TTL_SECONDS || 120),
  },
  backupCode: {
    ttlSeconds: Number(process.env.BACKUP_CODE_TTL_SECONDS || 180),
    maxAttempts: Number(process.env.BACKUP_CODE_MAX_ATTEMPTS || 5),
  },
  enforceMealWindows: bool(process.env.ENFORCE_MEAL_WINDOWS, false),
  timeZone: 'Africa/Kigali',
};
