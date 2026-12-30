const path = require('path');
const mysql = require('mysql2/promise');
const { buildSslOptions } = require('../config/ssl');

const backendDir = path.resolve(__dirname, '..', '..');
const localEnvFile = path.join(backendDir, '.env');
const cloudEnvFile = path.join(backendDir, '.env.migration');

require('dotenv').config({ path: cloudEnvFile });
require('dotenv').config({ path: localEnvFile });

const IDENTIFIER = /^[A-Za-z0-9_]+$/;

function required(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`[verify] Missing required environment variable: ${name}`);
    process.exit(1);
  }
  return value;
}

function validateName(name, label) {
  if (!IDENTIFIER.test(name)) {
    console.error(`[verify] ${label} must contain only letters, numbers, and underscores.`);
    process.exit(1);
  }
}

async function connect(options) {
  const ssl = options.sslPrefix ? buildSslOptions(options.sslPrefix) : undefined;
  return mysql.createConnection({
    host: options.host,
    port: options.port,
    user: options.user,
    password: options.password || '',
    database: options.database,
    dateStrings: true,
    connectTimeout: 20000,
    ...(ssl ? { ssl } : {}),
  });
}

async function tables(connection, database) {
  const [rows] = await connection.query(
    `SELECT table_name AS name, auto_increment AS autoIncrement
       FROM information_schema.tables
      WHERE table_schema = ? AND table_type = 'BASE TABLE'
      ORDER BY table_name`,
    [database]
  );
  return rows;
}

async function foreignKeys(connection, database) {
  const [rows] = await connection.query(
    `SELECT table_name AS tableName, constraint_name AS constraintName,
            referenced_table_name AS referencedTable, delete_rule AS deleteRule
       FROM information_schema.referential_constraints
      WHERE constraint_schema = ?
      ORDER BY table_name, constraint_name`,
    [database]
  );
  return rows;
}

async function rowCount(connection, database, table) {
  const [[row]] = await connection.query(
    `SELECT COUNT(*) AS count FROM \`${database}\`.\`${table}\``
  );
  return Number(row.count);
}

function fkKey(row) {
  return `${row.tableName}.${row.constraintName}->${row.referencedTable}(${row.deleteRule})`;
}

async function main() {
  const local = {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME,
    sslPrefix: 'DB',
  };
  const cloud = {
    host: process.env.CLOUD_DB_HOST,
    port: Number(process.env.CLOUD_DB_PORT || 3306),
    user: process.env.CLOUD_DB_USER,
    password: process.env.CLOUD_DB_PASSWORD || '',
    database: process.env.CLOUD_DB_NAME,
    sslPrefix: 'CLOUD_DB',
  };

  for (const [label, value] of Object.entries({
    DB_HOST: local.host,
    DB_USER: local.user,
    DB_NAME: local.database,
    CLOUD_DB_HOST: cloud.host,
    CLOUD_DB_USER: cloud.user,
    CLOUD_DB_NAME: cloud.database,
  })) {
    if (!value) {
      console.error(`[verify] Missing required environment variable: ${label}`);
      process.exit(1);
    }
  }

  validateName(local.database, 'DB_NAME');
  validateName(cloud.database, 'CLOUD_DB_NAME');

  let localConnection;
  let cloudConnection;
  let failed = false;

  try {
    localConnection = await connect(local);
    cloudConnection = await connect(cloud);

    console.log(`[verify] Local: ${local.host}:${local.port}/${local.database}`);
    console.log(`[verify] Cloud: ${cloud.host}:${cloud.port}/${cloud.database}`);

    const localTables = await tables(localConnection, local.database);
    const cloudTables = await tables(cloudConnection, cloud.database);
    const localNames = localTables.map((row) => row.name);
    const cloudNames = cloudTables.map((row) => row.name);

    const missing = localNames.filter((name) => !cloudNames.includes(name));
    const extra = cloudNames.filter((name) => !localNames.includes(name));
    if (missing.length) {
      failed = true;
      console.error(`[verify] Missing cloud tables: ${missing.join(', ')}`);
    }
    if (extra.length) {
      console.warn(`[verify] Extra cloud tables: ${extra.join(', ')}`);
    }

    console.log('\nTable                          local      cloud      status');
    console.log('-----------------------------  ---------  ---------  ------');
    let localTotal = 0;
    let cloudTotal = 0;
    for (const name of localNames) {
      const localCount = await rowCount(localConnection, local.database, name);
      localTotal += localCount;
      if (!cloudNames.includes(name)) {
        console.log(`${name.padEnd(30)}  ${String(localCount).padStart(9)}  ${'-'.padStart(9)}  MISSING`);
        continue;
      }
      const cloudCount = await rowCount(cloudConnection, cloud.database, name);
      cloudTotal += cloudCount;
      const ok = localCount === cloudCount;
      if (!ok) failed = true;
      console.log(
        `${name.padEnd(30)}  ${String(localCount).padStart(9)}  ${String(cloudCount).padStart(9)}  ${ok ? 'ok' : 'DIFF'}`
      );
    }
    for (const name of extra) {
      const cloudCount = await rowCount(cloudConnection, cloud.database, name);
      cloudTotal += cloudCount;
      console.log(`${name.padEnd(30)}  ${'-'.padStart(9)}  ${String(cloudCount).padStart(9)}  EXTRA`);
    }

    console.log('-----------------------------  ---------  ---------  ------');
    console.log(
      `${'TOTAL'.padEnd(30)}  ${String(localTotal).padStart(9)}  ${String(cloudTotal).padStart(9)}  ${
        localTotal === cloudTotal ? 'ok' : 'DIFF'
      }`
    );
    if (localTotal !== cloudTotal) failed = true;

    const localFks = await foreignKeys(localConnection, local.database);
    const cloudFks = await foreignKeys(cloudConnection, cloud.database);
    const localFkKeys = new Set(localFks.map(fkKey));
    const cloudFkKeys = new Set(cloudFks.map(fkKey));
    const missingFks = [...localFkKeys].filter((key) => !cloudFkKeys.has(key));
    const extraFks = [...cloudFkKeys].filter((key) => !localFkKeys.has(key));
    if (missingFks.length) {
      failed = true;
      console.error(`[verify] Missing foreign keys: ${missingFks.join(', ')}`);
    }
    if (extraFks.length) {
      console.warn(`[verify] Extra foreign keys: ${extraFks.join(', ')}`);
    }
    console.log(
      `[verify] Foreign keys: local=${localFkKeys.size}, cloud=${cloudFkKeys.size}, ` +
        `${missingFks.length ? 'DIFF' : 'ok'}`
    );

    const localAuto = new Map(localTables.map((row) => [row.name, row.autoIncrement]));
    const cloudAuto = new Map(cloudTables.map((row) => [row.name, row.autoIncrement]));
    const autoDiffs = [];
    for (const [name, localValue] of localAuto) {
      if (localValue === null || localValue === undefined) continue;
      const cloudValue = cloudAuto.get(name);
      if (cloudValue === null || cloudValue === undefined) continue;
      if (String(localValue) !== String(cloudValue)) {
        autoDiffs.push(`${name}: local=${localValue}, cloud=${cloudValue}`);
      }
    }
    if (autoDiffs.length) {
      console.warn('[verify] AUTO_INCREMENT differences (usually cosmetic after import):');
      for (const item of autoDiffs) console.warn(`  ${item}`);
    } else {
      console.log('[verify] AUTO_INCREMENT values: ok');
    }

    if (failed) {
      console.error('[verify] Migration verification found differences.');
      process.exitCode = 1;
    } else {
      console.log('[verify] Migration verification passed: tables and row counts match.');
    }
  } catch (error) {
    console.error('[verify] Failed:', error.message);
    process.exitCode = 1;
  } finally {
    if (localConnection) await localConnection.end();
    if (cloudConnection) await cloudConnection.end();
  }
}

main();
