const crypto = require('crypto');
const { pool } = require('../config/db');
const config = require('../config/env');
const HttpError = require('../utils/httpError');
const { todayKigali, currentMealWindow, toMysqlDateTime, diffDaysInclusive } = require('../utils/dates');
const { parseToken, generateSignedToken, hashBackupCode, normalizeBackupCode } = require('./qr');
const { recordAudit } = require('./audit');
const { applyMealConsumption } = require('./stock');

const BACKUP_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const BACKUP_CODE_LENGTH = 8;

async function getActiveSubscription(studentId, date = todayKigali(), connection = pool, lock = false) {
  const [rows] = await connection.query(
    `SELECT s.id, s.student_id, s.package_id, s.start_date, s.end_date, s.status,
            p.name AS package_name, p.description AS package_description, p.meal_scope, p.price, p.duration_days
     FROM subscriptions s
     JOIN meal_packages p ON p.id = s.package_id
     WHERE s.student_id = ? AND s.status = 'active' AND s.start_date <= ? AND s.end_date >= ?
     ORDER BY s.end_date DESC
     LIMIT 1${lock ? ' FOR UPDATE' : ''}`,
    [studentId, date, date]
  );
  if (!rows.length) return null;
  const row = rows[0];
  return {
    id: row.id,
    packageId: row.package_id,
    packageName: row.package_name,
    packageDescription: row.package_description,
    mealScope: row.meal_scope,
    price: Number(row.price),
    durationDays: row.duration_days,
    startDate: row.start_date,
    endDate: row.end_date,
    daysRemaining: diffDaysInclusive(date, row.end_date),
    status: row.status,
  };
}

async function getMealsForDate(studentId, date = todayKigali(), connection = pool) {
  const [rows] = await connection.query(
    `SELECT id, meal_type, meal_date, served_at
     FROM meal_records WHERE student_id = ? AND meal_date = ?
     ORDER BY served_at ASC`,
    [studentId, date]
  );
  return rows.map((row) => ({
    id: row.id,
    mealType: row.meal_type,
    mealDate: row.meal_date,
    servedAt: row.served_at,
  }));
}

function remainingMeals(subscription, meals) {
  if (!subscription) return [];
  const collected = new Set(meals.map((meal) => meal.mealType));
  const allowed =
    subscription.mealScope === 'both' ? ['lunch', 'dinner'] : [subscription.mealScope];
  return allowed.filter((meal) => !collected.has(meal));
}

function assertMealWindow(mealType) {
  if (!config.enforceMealWindows) return;
  const window = currentMealWindow();
  if (!window) {
    throw new HttpError(400, 'Meal service is currently closed. Lunch is 10:00-16:00 and dinner is 17:00-22:00.');
  }
  if (window !== mealType) {
    throw new HttpError(400, `It is currently the ${window} service window. Select ${window}.`);
  }
}

function randomBackupCode() {
  const bytes = crypto.randomBytes(BACKUP_CODE_LENGTH);
  let value = '';
  for (let index = 0; index < bytes.length; index += 1) {
    value += BACKUP_ALPHABET[bytes[index] % BACKUP_ALPHABET.length];
  }
  return `${value.slice(0, 4)}-${value.slice(4)}`;
}

function secureCompareHex(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  try {
    const a = Buffer.from(left, 'hex');
    const b = Buffer.from(right, 'hex');
    return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

async function assertEligible({ connection, studentId, fullName, mealType, subscription, date }) {
  if (subscription.mealScope !== 'both' && subscription.mealScope !== mealType) {
    throw new HttpError(
      403,
      `This student's ${subscription.packageName} does not cover ${mealType}.`
    );
  }

  const [[existing]] = await connection.query(
    `SELECT id FROM meal_records
     WHERE student_id = ? AND meal_date = ? AND meal_type = ? LIMIT 1`,
    [studentId, date, mealType]
  );
  if (existing) {
    throw new HttpError(
      409,
      `${fullName} has already collected ${mealType} today. Each meal is allowed once per day.`
    );
  }
}

async function serveMeal({
  connection,
  studentId,
  fullName,
  studentNumber,
  mealType,
  subscription,
  staffId,
  ip,
  date,
  method,
  qrTokenId = null,
  backupCodeId = null,
}) {
  const servedAt = toMysqlDateTime(new Date());
  let insertId;

  try {
    const [result] = await connection.query(
      `INSERT INTO meal_records
         (student_id, meal_type, meal_date, served_by, token_id, backup_code_id, verification_method, served_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [studentId, mealType, date, staffId, qrTokenId, backupCodeId, method, servedAt]
    );
    insertId = result.insertId;
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      throw new HttpError(
        409,
        `${fullName} has already collected ${mealType} today. Each meal is allowed once per day.`
      );
    }
    throw error;
  }

  const consumption = await applyMealConsumption(connection, {
    mealType,
    reference: `MEAL-${insertId}`,
    userId: staffId,
  });

  await recordAudit(
    {
      actorId: staffId,
      action: 'MEAL_VERIFIED',
      entity: 'meal_record',
      entityId: insertId,
      details: {
        studentId,
        studentNumber,
        mealType,
        mealDate: date,
        package: subscription.packageName,
        method,
      },
      ip,
    },
    connection
  );

  const meals = await getMealsForDate(studentId, date, connection);
  const verificationId = `MV-${crypto
    .createHash('sha1')
    .update(`${insertId}-${servedAt}`)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase()}`;

  return { insertId, servedAt, consumption, meals, verificationId };
}

async function createQrToken(student) {
  const today = todayKigali();
  const subscription = await getActiveSubscription(student.id, today);
  if (!subscription) {
    throw new HttpError(
      403,
      'You do not have an active meal subscription. Please contact the restaurant or Finance Office.'
    );
  }

  const meals = await getMealsForDate(student.id, today);
  const remaining = remainingMeals(subscription, meals);
  if (!remaining.length) {
    throw new HttpError(409, 'You have already collected all meals available on your plan today.');
  }

  const token = generateSignedToken();
  const expiresAt = toMysqlDateTime(token.expiresAt);
  await pool.query(
    `INSERT INTO qr_tokens (student_id, token_hash, expires_at) VALUES (?, ?, ?)`,
    [student.id, token.hash, expiresAt]
  );

  return {
    qrPayload: token.qrPayload,
    expiresAt: token.expiresAt.toISOString(),
    ttlSeconds: config.qr.ttlSeconds,
    subscription,
    meals,
    remainingMeals: remaining,
  };
}

async function createBackupCode(student) {
  const today = todayKigali();
  const subscription = await getActiveSubscription(student.id, today);
  if (!subscription) {
    throw new HttpError(
      403,
      'You do not have an active meal subscription. Please contact the restaurant or Finance Office.'
    );
  }

  const meals = await getMealsForDate(student.id, today);
  const remaining = remainingMeals(subscription, meals);
  if (!remaining.length) {
    throw new HttpError(409, 'You have already collected all meals available on your plan today.');
  }

  const code = randomBackupCode();
  const codeHash = hashBackupCode(code);
  const expiresAt = new Date(Date.now() + config.backupCode.ttlSeconds * 1000);
  const now = toMysqlDateTime(new Date());
  const expiresAtMysql = toMysqlDateTime(expiresAt);

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.query(
      `UPDATE meal_backup_codes SET used_at = ? WHERE student_id = ? AND used_at IS NULL`,
      [now, student.id]
    );
    await connection.query(
      `INSERT INTO meal_backup_codes (student_id, code_hash, expires_at, attempts, max_attempts)
       VALUES (?, ?, ?, 0, ?)`,
      [student.id, codeHash, expiresAtMysql, config.backupCode.maxAttempts]
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') {
      throw new HttpError(409, 'Could not generate a unique backup code. Please try again.');
    }
    throw error;
  } finally {
    connection.release();
  }

  return {
    code,
    expiresAt: expiresAt.toISOString(),
    ttlSeconds: config.backupCode.ttlSeconds,
    maxAttempts: config.backupCode.maxAttempts,
    subscription,
    meals,
    remainingMeals: remaining,
  };
}

async function verifyMeal({ token, mealType, staffId, ip }) {
  const { hash } = parseToken(token);
  assertMealWindow(mealType);

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [[qr]] = await connection.query(
      `SELECT q.id, q.student_id, q.expires_at, q.used_at,
              u.full_name, u.email, u.status,
              sp.student_number, sp.program, sp.department
       FROM qr_tokens q
       JOIN users u ON u.id = q.student_id
       LEFT JOIN student_profiles sp ON sp.user_id = u.id
       WHERE q.token_hash = ?
       LIMIT 1 FOR UPDATE`,
      [hash]
    );

    if (!qr) throw new HttpError(404, 'This QR code is not recognised. Ask the student to refresh it.');
    if (qr.status !== 'active') throw new HttpError(403, 'This student account is inactive.');
    if (qr.used_at) {
      throw new HttpError(409, 'This QR code has already been used. Ask the student to refresh and try again.');
    }

    const expiresAt = new Date(`${String(qr.expires_at).replace(' ', 'T')}Z`);
    if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() < Date.now()) {
      throw new HttpError(410, 'This QR code has expired. Ask the student to generate a new one.');
    }

    const today = todayKigali();
    const subscription = await getActiveSubscription(qr.student_id, today, connection, true);
    if (!subscription) {
      throw new HttpError(403, 'This student has no active meal subscription for today.');
    }

    await assertEligible({
      connection,
      studentId: qr.student_id,
      fullName: qr.full_name,
      mealType,
      subscription,
      date: today,
    });

    const served = await serveMeal({
      connection,
      studentId: qr.student_id,
      fullName: qr.full_name,
      studentNumber: qr.student_number,
      mealType,
      subscription,
      staffId,
      ip,
      date: today,
      method: 'qr',
      qrTokenId: qr.id,
    });

    await connection.query(`UPDATE qr_tokens SET used_at = ? WHERE id = ?`, [served.servedAt, qr.id]);
    await connection.commit();

    return {
      mealRecordId: served.insertId,
      student: {
        id: qr.student_id,
        fullName: qr.full_name,
        studentNumber: qr.student_number,
        program: qr.program,
        department: qr.department,
      },
      mealType,
      mealDate: today,
      servedAt: served.servedAt,
      subscription,
      todayMeals: served.meals,
      consumption: served.consumption,
      verificationId: served.verificationId,
      method: 'qr',
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function verifyBackupCode({ studentNumber, code, mealType, staffId, ip }) {
  assertMealWindow(mealType);

  const normalizedStudentNumber = String(studentNumber || '').trim();
  const normalizedCode = normalizeBackupCode(code);
  if (normalizedCode.length !== BACKUP_CODE_LENGTH) {
    throw new HttpError(
      400,
      'Enter the 8-character backup code shown on the student meal card (for example ABCD-EFGH).'
    );
  }
  const codeHash = hashBackupCode(normalizedCode);

  const [[candidate]] = await pool.query(
    `SELECT bc.id, bc.code_hash, bc.expires_at, bc.used_at, bc.attempts, bc.max_attempts
     FROM meal_backup_codes bc
     JOIN student_profiles sp ON sp.user_id = bc.student_id
     WHERE sp.student_number = ? AND bc.used_at IS NULL
     ORDER BY bc.id DESC
     LIMIT 1`,
    [normalizedStudentNumber]
  );

  if (!candidate) {
    throw new HttpError(
      404,
      'No active backup code was found for that student number. Ask the student to generate a new code.'
    );
  }

  const candidateExpiry = new Date(`${String(candidate.expires_at).replace(' ', 'T')}Z`);
  if (Number.isNaN(candidateExpiry.getTime()) || candidateExpiry.getTime() < Date.now()) {
    throw new HttpError(410, 'This backup code has expired. Ask the student to generate a new one.');
  }

  if (candidate.attempts >= candidate.max_attempts) {
    throw new HttpError(
      429,
      'This backup code is locked after too many incorrect attempts. Ask the student to generate a new one.'
    );
  }

  if (!secureCompareHex(candidate.code_hash, codeHash)) {
    const attempts = candidate.attempts + 1;
    if (attempts >= candidate.max_attempts) {
      await pool.query(`UPDATE meal_backup_codes SET attempts = ?, used_at = ? WHERE id = ?`, [
        attempts,
        toMysqlDateTime(new Date()),
        candidate.id,
      ]);
      throw new HttpError(
        429,
        'Too many incorrect backup codes. This code has been cancelled for security. Ask the student to generate a new one.'
      );
    }
    await pool.query(`UPDATE meal_backup_codes SET attempts = ? WHERE id = ?`, [
      attempts,
      candidate.id,
    ]);
    throw new HttpError(
      400,
      `Incorrect backup code. ${candidate.max_attempts - attempts} attempt(s) remaining.`
    );
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [[row]] = await connection.query(
      `SELECT bc.id, bc.student_id, bc.expires_at, bc.used_at, bc.attempts, bc.max_attempts,
              u.full_name, u.email, u.status,
              sp.student_number, sp.program, sp.department
       FROM meal_backup_codes bc
       JOIN users u ON u.id = bc.student_id
       LEFT JOIN student_profiles sp ON sp.user_id = u.id
       WHERE bc.id = ?
       LIMIT 1 FOR UPDATE`,
      [candidate.id]
    );

    if (!row) {
      throw new HttpError(404, 'This backup code is no longer available. Ask the student to generate a new one.');
    }
    if (row.used_at) {
      throw new HttpError(409, 'This backup code has already been used. Ask the student to generate a new one.');
    }
    if (row.status !== 'active') throw new HttpError(403, 'This student account is inactive.');

    const expiresAt = new Date(`${String(row.expires_at).replace(' ', 'T')}Z`);
    if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() < Date.now()) {
      throw new HttpError(410, 'This backup code has expired. Ask the student to generate a new one.');
    }

    const today = todayKigali();
    const subscription = await getActiveSubscription(row.student_id, today, connection, true);
    if (!subscription) {
      throw new HttpError(403, 'This student has no active meal subscription for today.');
    }

    await assertEligible({
      connection,
      studentId: row.student_id,
      fullName: row.full_name,
      mealType,
      subscription,
      date: today,
    });

    const served = await serveMeal({
      connection,
      studentId: row.student_id,
      fullName: row.full_name,
      studentNumber: row.student_number,
      mealType,
      subscription,
      staffId,
      ip,
      date: today,
      method: 'backup_code',
      backupCodeId: row.id,
    });

    await connection.query(`UPDATE meal_backup_codes SET used_at = ? WHERE id = ?`, [
      served.servedAt,
      row.id,
    ]);
    await connection.commit();

    return {
      mealRecordId: served.insertId,
      student: {
        id: row.student_id,
        fullName: row.full_name,
        studentNumber: row.student_number,
        program: row.program,
        department: row.department,
      },
      mealType,
      mealDate: today,
      servedAt: served.servedAt,
      subscription,
      todayMeals: served.meals,
      consumption: served.consumption,
      verificationId: served.verificationId,
      method: 'backup_code',
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {
  getActiveSubscription,
  getMealsForDate,
  remainingMeals,
  createQrToken,
  createBackupCode,
  verifyMeal,
  verifyBackupCode,
};
