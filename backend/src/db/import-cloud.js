const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { buildSslOptions, bool } = require('../config/ssl');

const backendDir = path.resolve(__dirname, '..', '..');
const projectRoot = path.resolve(backendDir, '..');
const envFile = path.join(backendDir, '.env.migration');
require('dotenv').config({ path: envFile });

const IDENTIFIER = /^[A-Za-z0-9_]+$/;

function required(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`[import] Missing required environment variable: ${name}`);
    process.exit(1);
  }
  return value;
}

function latestDump() {
  const backupDir = path.join(projectRoot, 'backups');
  if (!fs.existsSync(backupDir)) {
    console.error(`[import] Backup directory not found: ${backupDir}`);
    process.exit(1);
  }
  const candidates = fs
    .readdirSync(backupDir)
    .filter((name) => /^unimeal-.*\.sql$/i.test(name))
    .sort()
    .reverse();
  if (!candidates.length) {
    console.error(`[import] No unimeal-*.sql backup found in ${backupDir}`);
    process.exit(1);
  }
  return path.join(backupDir, candidates[0]);
}

function stripDatabaseStatements(sql) {
  return sql
    .split(/\r?\n/)
    .filter((line) => !/^\s*CREATE\s+DATABASE\b/i.test(line))
    .filter((line) => !/^\s*USE\s+`/i.test(line))
    .join('\n');
}

async function tableNames(connection, database) {
  const [rows] = await connection.query(
    `SELECT table_name AS name
       FROM information_schema.tables
      WHERE table_schema = ? AND table_type = 'BASE TABLE'
      ORDER BY table_name`,
    [database]
  );
  return rows.map((row) => row.name);
}

async function countRows(connection, database, table) {
  const [[row]] = await connection.query(
    `SELECT COUNT(*) AS count FROM \`${database}\`.\`${table}\``
  );
  return Number(row.count);
}

async function main() {
  const host = required('CLOUD_DB_HOST');
  const user = required('CLOUD_DB_USER');
  const database = required('CLOUD_DB_NAME');
  const password = process.env.CLOUD_DB_PASSWORD || '';
  const port = Number(process.env.CLOUD_DB_PORT || 3306);

  if (!IDENTIFIER.test(database)) {
    console.error('[import] CLOUD_DB_NAME must contain only letters, numbers, and underscores.');
    process.exit(1);
  }

  const sqlFile = process.env.MIGRATION_SQL_FILE
    ? path.resolve(process.env.MIGRATION_SQL_FILE)
    : latestDump();

  if (!fs.existsSync(sqlFile)) {
    console.error(`[import] SQL file not found: ${sqlFile}`);
    process.exit(1);
  }

  const sql = stripDatabaseStatements(fs.readFileSync(sqlFile, 'utf8'));
  const ssl = buildSslOptions('CLOUD_DB');

  console.log(`[import] Source: ${sqlFile}`);
  console.log(`[import] Target: ${host}:${port}/${database} (TLS: ${ssl ? 'yes' : 'no'})`);

  if (!fs.existsSync(envFile)) {
    console.warn('[import] backend/.env.migration was not found; using process environment variables.');
  }

  let connection;
  try {
    connection = await mysql.createConnection({
      host,
      port,
      user,
      password,
      multipleStatements: true,
      connectTimeout: 20000,
      ...(ssl ? { ssl } : {}),
    });

    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await connection.query(`USE \`${database}\``);

    const existing = await tableNames(connection, database);
    if (existing.length && !bool(process.env.MIGRATION_ALLOW_NONEMPTY, false)) {
      console.error(
        `[import] Refusing to import into a non-empty database (${existing.length} tables found).`
      );
      console.error(
        '[import] Create a fresh empty database, or restore this dump into an empty schema.'
      );
      console.error(
        '[import] No tables were changed. This script never drops existing data automatically.'
      );
      process.exitCode = 1;
      return;
    }

    console.log('[import] Running SQL dump...');
    await connection.query(sql);
    console.log('[import] Import finished. Row counts:');

    const tables = await tableNames(connection, database);
    let total = 0;
    for (const table of tables) {
      const count = await countRows(connection, database, table);
      total += count;
      console.log(`  ${table.padEnd(24)} ${count}`);
    }
    console.log(`[import] Tables: ${tables.length}, rows: ${total}`);
  } catch (error) {
    console.error('[import] Failed:', error.message);
    if (/ACCESS DENIED|ER_ACCESS_DENIED_ERROR/i.test(error.message)) {
      console.error('[import] Check CLOUD_DB_USER and CLOUD_DB_PASSWORD in backend/.env.migration.');
    }
    if (/CERT|TLS|SSL/i.test(error.message)) {
      console.error(
        '[import] Check CLOUD_DB_SSL, CLOUD_DB_SSL_CA_PATH, and CLOUD_DB_SSL_REJECT_UNAUTHORIZED.'
      );
    }
    process.exitCode = 1;
  } finally {
    if (connection) await connection.end();
  }
}

main();
