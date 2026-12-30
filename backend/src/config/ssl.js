const fs = require('fs');
const path = require('path');

function bool(value, fallback = false) {
  if (value === undefined) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

/**
 * Builds mysql2 TLS options from environment variables.
 *
 * DB_SSL=true enables TLS. If DB_SSL_CA (PEM text) or DB_SSL_CA_PATH (file)
 * is provided, the server certificate is verified against that CA. Keep
 * DB_SSL_REJECT_UNAUTHORIZED=true in production.
 */
function buildSslOptions(prefix = 'DB') {
  if (!bool(process.env[`${prefix}_SSL`], false)) return undefined;

  let ca = process.env[`${prefix}_SSL_CA`];
  if (ca) {
    ca = ca.replace(/\\n/g, '\n');
  } else if (process.env[`${prefix}_SSL_CA_PATH`]) {
    const caPath = path.resolve(process.env[`${prefix}_SSL_CA_PATH`]);
    ca = fs.readFileSync(caPath, 'utf8');
  }

  return {
    ...(ca ? { ca } : {}),
    rejectUnauthorized: bool(process.env[`${prefix}_SSL_REJECT_UNAUTHORIZED`], true),
    minVersion: 'TLSv1.2',
  };
}

module.exports = { bool, buildSslOptions };
