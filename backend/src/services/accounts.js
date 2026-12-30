const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');
const { recordAudit } = require('./audit');
const { getUserById } = require('../middleware/auth');

async function createStudentAccount(data, actor, ip) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const hash = await bcrypt.hash(data.password, 12);
    const [result] = await connection.query(
      `INSERT INTO users (full_name, email, password_hash, role, phone, profile_picture, status)
       VALUES (?, ?, ?, 'student', ?, ?, ?)`,
      [
        data.fullName,
        data.email,
        hash,
        data.phone || null,
        data.profilePicture || null,
        data.status || 'active',
      ]
    );
    await connection.query(
      `INSERT INTO student_profiles (user_id, student_number, program, department, year_of_study)
       VALUES (?, ?, ?, ?, ?)`,
      [
        result.insertId,
        data.studentNumber,
        data.program,
        data.department || null,
        data.yearOfStudy || null,
      ]
    );
    await recordAudit(
      {
        actorId: actor?.id,
        action: 'STUDENT_CREATED',
        entity: 'user',
        entityId: result.insertId,
        details: { fullName: data.fullName, email: data.email, studentNumber: data.studentNumber },
        ip,
      },
      connection
    );
    await connection.commit();
    return getUserById(result.insertId);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function createStaffAccount(data, actor, ip) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const hash = await bcrypt.hash(data.password, 12);
    const [result] = await connection.query(
      `INSERT INTO users (full_name, email, password_hash, role, phone, status)
       VALUES (?, ?, ?, 'staff', ?, ?)`,
      [data.fullName, data.email, hash, data.phone || null, data.status || 'active']
    );
    await connection.query(
      `INSERT INTO staff_profiles (user_id, staff_number, restaurant_name, position)
       VALUES (?, ?, ?, ?)`,
      [result.insertId, data.staffNumber, data.restaurantName, data.position || null]
    );
    await recordAudit(
      {
        actorId: actor?.id,
        action: 'STAFF_CREATED',
        entity: 'user',
        entityId: result.insertId,
        details: { fullName: data.fullName, email: data.email, staffNumber: data.staffNumber },
        ip,
      },
      connection
    );
    await connection.commit();
    return getUserById(result.insertId);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function createStockManagerAccount(data, actor, ip) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const hash = await bcrypt.hash(data.password, 12);
    const [result] = await connection.query(
      `INSERT INTO users (full_name, email, password_hash, role, phone, status)
       VALUES (?, ?, ?, 'stock_manager', ?, ?)`,
      [data.fullName, data.email, hash, data.phone || null, data.status || 'active']
    );
    await connection.query(
      `INSERT INTO staff_profiles (user_id, staff_number, restaurant_name, position)
       VALUES (?, ?, ?, ?)`,
      [result.insertId, data.staffNumber, data.restaurantName || 'Main Campus Restaurant', data.position || 'Stock Manager']
    );
    await recordAudit(
      {
        actorId: actor?.id,
        action: 'STOCK_MANAGER_CREATED',
        entity: 'user',
        entityId: result.insertId,
        details: { fullName: data.fullName, email: data.email, staffNumber: data.staffNumber },
        ip,
      },
      connection
    );
    await connection.commit();
    return getUserById(result.insertId);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = { createStudentAccount, createStaffAccount, createStockManagerAccount };
