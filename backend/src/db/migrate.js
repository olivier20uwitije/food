const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const config = require('../config/env');

async function migrate() {
  const connection = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    multipleStatements: true,
  });

  try {
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${config.db.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await connection.query(`USE \`${config.db.database}\``);
    const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await connection.query(schema);
    console.log(`[db] Schema applied to database "${config.db.database}".`);

    const [[column]] = await connection.query(
      `SELECT COUNT(*) AS count
       FROM information_schema.columns
       WHERE table_schema = ? AND table_name = 'users' AND column_name = 'profile_picture'`,
      [config.db.database]
    );
    if (!Number(column.count)) {
      await connection.query('ALTER TABLE users ADD COLUMN profile_picture MEDIUMTEXT NULL AFTER phone');
      console.log('[db] Added users.profile_picture column.');
    }

    const [[methodColumn]] = await connection.query(
      `SELECT COUNT(*) AS count
       FROM information_schema.columns
       WHERE table_schema = ? AND table_name = 'meal_records' AND column_name = 'verification_method'`,
      [config.db.database]
    );
    if (!Number(methodColumn.count)) {
      await connection.query(
        `ALTER TABLE meal_records
           ADD COLUMN backup_code_id INT UNSIGNED NULL AFTER token_id,
           ADD COLUMN verification_method ENUM('qr', 'backup_code') NOT NULL DEFAULT 'qr' AFTER backup_code_id`
      );
      console.log('[db] Added meal_records backup-code verification columns.');
    }

    const [[backupForeignKey]] = await connection.query(
      `SELECT COUNT(*) AS count
       FROM information_schema.table_constraints
       WHERE table_schema = ? AND table_name = 'meal_records' AND constraint_name = 'fk_meals_backup_code'`,
      [config.db.database]
    );
    if (!Number(backupForeignKey.count)) {
      await connection.query(
        `ALTER TABLE meal_records
           ADD CONSTRAINT fk_meals_backup_code
           FOREIGN KEY (backup_code_id) REFERENCES meal_backup_codes (id) ON DELETE SET NULL`
      );
      console.log('[db] Added meal_records backup-code foreign key.');
    }
  } finally {
    await connection.end();
  }
}

migrate().catch((error) => {
  console.error('[db] Migration failed:', error.message);
  process.exit(1);
});
