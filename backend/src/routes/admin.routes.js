const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');
const validate = require('../middleware/validate');
const { authenticate, authorize, getUserById } = require('../middleware/auth');
const { recordAudit } = require('../services/audit');
const {
  createStudentAccount,
  createStaffAccount,
  createStockManagerAccount,
} = require('../services/accounts');
const { todayKigali, addDays, toMysqlDateTime } = require('../utils/dates');
const { pagination, paginated } = require('../utils/pagination');
const {
  adminCreateStudentSchema,
  adminUpdateStudentSchema,
  adminCreateStaffSchema,
  adminUpdateStaffSchema,
  adminCreateStockManagerSchema,
  adminUpdateStockManagerSchema,
  resetPasswordSchema,
  packageSchema,
  packageUpdateSchema,
  paymentSchema,
  announcementSchema,
  announcementUpdateSchema,
  knowledgeSchema,
  knowledgeUpdateSchema,
  studentListQuerySchema,
  listQuerySchema,
  paymentListQuerySchema,
  staffRecordsQuerySchema,
  auditQuerySchema,
  knowledgeListQuerySchema,
  idParamSchema,
  reportQuerySchema,
} = require('../validators/schemas');

const router = express.Router();
router.use(authenticate, authorize('admin'));

const q = async (sql, params = []) => (await pool.query(sql, params))[0];

function buildTrend(rows, dates) {
  const map = new Map(dates.map((date) => [date, { date, lunch: 0, dinner: 0, total: 0 }]));
  for (const row of rows) {
    const item = map.get(row.meal_date);
    if (item) {
      item[row.meal_type] = Number(row.count);
      item.total += Number(row.count);
    }
  }
  return Array.from(map.values());
}

function csvEscape(value) {
  const stringValue = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(stringValue)) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }
  return stringValue;
}

router.get(
  '/stats',
  asyncHandler(async (req, res) => {
    const today = todayKigali();
    const month = today.slice(0, 7);
    const dates = Array.from({ length: 7 }, (_, index) => addDays(today, index - 6));

    const [
      students,
      staff,
      subscriptions,
      mealCounts,
      revenue,
      pending,
      knowledge,
      announcements,
      trendRows,
      recentMeals,
      recentAudit,
    ] = await Promise.all([
      q(`SELECT COUNT(*) AS count FROM users WHERE role = 'student' AND status = 'active'`),
      q(`SELECT COUNT(*) AS count FROM users WHERE role = 'staff' AND status = 'active'`),
      q(
        `SELECT COUNT(*) AS count FROM subscriptions
         WHERE status = 'active' AND start_date <= ? AND end_date >= ?`,
        [today, today]
      ),
      q(
        `SELECT meal_type, COUNT(*) AS count FROM meal_records
         WHERE meal_date = ? GROUP BY meal_type`,
        [today]
      ),
      q(
        `SELECT COALESCE(SUM(amount), 0) AS total FROM payments
         WHERE status = 'completed' AND DATE_FORMAT(paid_at, '%Y-%m') = ?`,
        [month]
      ),
      q(`SELECT COUNT(*) AS count FROM payments WHERE status = 'pending'`),
      q(`SELECT COUNT(*) AS count FROM ai_knowledge`),
      q(`SELECT COUNT(*) AS count FROM announcements WHERE active = 1`),
      q(
        `SELECT meal_date, meal_type, COUNT(*) AS count FROM meal_records
         WHERE meal_date BETWEEN ? AND ?
         GROUP BY meal_date, meal_type ORDER BY meal_date ASC`,
        [dates[0], today]
      ),
      q(
        `SELECT mr.id, mr.meal_type, mr.meal_date, mr.served_at,
                u.full_name, sp.student_number
         FROM meal_records mr
         JOIN users u ON u.id = mr.student_id
         LEFT JOIN student_profiles sp ON sp.user_id = u.id
         ORDER BY mr.served_at DESC LIMIT 6`
      ),
      q(
        `SELECT a.id, a.action, a.entity, a.created_at, a.details, u.full_name AS actor_name
         FROM audit_logs a
         LEFT JOIN users u ON u.id = a.actor_id
         ORDER BY a.created_at DESC LIMIT 6`
      ),
    ]);

    const lunch = mealCounts.find((row) => row.meal_type === 'lunch')?.count || 0;
    const dinner = mealCounts.find((row) => row.meal_type === 'dinner')?.count || 0;

    res.json({
      success: true,
      data: {
        today,
        counts: {
          students: Number(students[0].count),
          staff: Number(staff[0].count),
          activeSubscriptions: Number(subscriptions[0].count),
          lunchToday: Number(lunch),
          dinnerToday: Number(dinner),
          mealsToday: Number(lunch) + Number(dinner),
          revenueThisMonth: Number(revenue[0].total),
          pendingPayments: Number(pending[0].count),
          knowledgeEntries: Number(knowledge[0].count),
          activeAnnouncements: Number(announcements[0].count),
        },
        trend: buildTrend(trendRows, dates),
        recentMeals,
        recentAudit,
      },
    });
  })
);

router.get(
  '/reports',
  validate({ query: reportQuerySchema }),
  asyncHandler(async (req, res) => {
    const today = todayKigali();
    const to = req.validatedQuery.to || today;
    const from = req.validatedQuery.from || addDays(to, -29);
    if (from > to) throw new HttpError(400, 'The start date must be before the end date.');

    const dates = [];
    for (let date = from; date <= to; date = addDays(date, 1)) dates.push(date);
    if (dates.length > 120) throw new HttpError(400, 'Select a range of 120 days or fewer.');

    const [summary, byType, trendRows, revenueByMethod, topPackages, subscriberCounts] =
      await Promise.all([
        q(
          `SELECT COUNT(*) AS meals, COUNT(DISTINCT student_id) AS students
           FROM meal_records WHERE meal_date BETWEEN ? AND ?`,
          [from, to]
        ),
        q(
          `SELECT meal_type, COUNT(*) AS count FROM meal_records
           WHERE meal_date BETWEEN ? AND ? GROUP BY meal_type`,
          [from, to]
        ),
        q(
          `SELECT meal_date, meal_type, COUNT(*) AS count FROM meal_records
           WHERE meal_date BETWEEN ? AND ? GROUP BY meal_date, meal_type`,
          [from, to]
        ),
        q(
          `SELECT method, COUNT(*) AS transactions, COALESCE(SUM(amount), 0) AS total
           FROM payments
           WHERE status = 'completed' AND DATE(paid_at) BETWEEN ? AND ?
           GROUP BY method`,
          [from, to]
        ),
        q(
          `SELECT p.name, COUNT(s.id) AS subscriptions, COALESCE(SUM(pay.amount), 0) AS revenue
           FROM subscriptions s
           JOIN meal_packages p ON p.id = s.package_id
           LEFT JOIN payments pay ON pay.package_id = p.id AND pay.status = 'completed'
             AND DATE(pay.paid_at) BETWEEN ? AND ?
           WHERE s.created_at >= ? AND s.created_at < DATE_ADD(?, INTERVAL 1 DAY)
           GROUP BY p.id, p.name
           ORDER BY subscriptions DESC LIMIT 5`,
          [from, to, from, to]
        ),
        q(
          `SELECT
             COUNT(*) AS total_subscriptions,
             SUM(status = 'active') AS active,
             SUM(status = 'expired') AS expired,
             SUM(status = 'cancelled') AS cancelled
           FROM subscriptions`
        ),
      ]);

    const lunch = byType.find((row) => row.meal_type === 'lunch')?.count || 0;
    const dinner = byType.find((row) => row.meal_type === 'dinner')?.count || 0;
    const revenueTotal = revenueByMethod.reduce((sum, row) => sum + Number(row.total), 0);

    res.json({
      success: true,
      data: {
        range: { from, to },
        summary: {
          meals: Number(summary[0].meals),
          studentsServed: Number(summary[0].students),
          lunch: Number(lunch),
          dinner: Number(dinner),
          revenue: revenueTotal,
        },
        trend: buildTrend(trendRows, dates),
        revenueByMethod,
        topPackages,
        subscriberCounts: subscriberCounts[0],
      },
    });
  })
);

router.get(
  '/students',
  validate({ query: studentListQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery;
    const { page, limit, offset } = pagination(query, 10);
    const today = todayKigali();
    const clauses = ["u.role = 'student'"];
    const params = [];

    if (query.search) {
      clauses.push(
        '(u.full_name LIKE ? OR u.email LIKE ? OR sp.student_number LIKE ? OR u.phone LIKE ?)'
      );
      const term = `%${query.search}%`;
      params.push(term, term, term, term);
    }
    if (query.status) {
      clauses.push('u.status = ?');
      params.push(query.status);
    }

    const where = clauses.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       WHERE ${where}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.status, u.created_at,
              sp.student_number, sp.program, sp.department, sp.year_of_study,
              s.id AS subscription_id, s.start_date, s.end_date, s.status AS subscription_status,
              p.name AS package_name, p.meal_scope,
              EXISTS(SELECT 1 FROM meal_records m WHERE m.student_id = u.id AND m.meal_date = ? AND m.meal_type = 'lunch') AS lunch_today,
              EXISTS(SELECT 1 FROM meal_records m WHERE m.student_id = u.id AND m.meal_date = ? AND m.meal_type = 'dinner') AS dinner_today
       FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       LEFT JOIN subscriptions s ON s.id = (
         SELECT s2.id FROM subscriptions s2 WHERE s2.student_id = u.id
         ORDER BY (s2.status = 'active') DESC, s2.end_date DESC LIMIT 1
       )
       LEFT JOIN meal_packages p ON p.id = s.package_id
       WHERE ${where}
       ORDER BY u.created_at DESC
       LIMIT ? OFFSET ?`,
      [today, today, ...params, limit, offset]
    );

    const items = rows.map((row) => {
      const planActive =
        row.subscription_status === 'active' &&
        row.start_date <= today &&
        row.end_date >= today;
      return {
        id: row.id,
        fullName: row.full_name,
        email: row.email,
        phone: row.phone,
        status: row.status,
        createdAt: row.created_at,
        studentNumber: row.student_number,
        program: row.program,
        department: row.department,
        yearOfStudy: row.year_of_study,
        subscription: row.subscription_id
          ? {
              id: row.subscription_id,
              packageName: row.package_name,
              mealScope: row.meal_scope,
              startDate: row.start_date,
              endDate: row.end_date,
              status: row.subscription_status,
              active: planActive,
            }
          : null,
        todayMeals: [
          ...(row.lunch_today ? ['lunch'] : []),
          ...(row.dinner_today ? ['dinner'] : []),
        ],
      };
    });

    res.json({ success: true, data: paginated(items, countRow.total, { page, limit }) });
  })
);

router.post(
  '/students',
  validate({ body: adminCreateStudentSchema }),
  asyncHandler(async (req, res) => {
    const user = await createStudentAccount(req.body, req.user, req.ip);
    res.status(201).json({ success: true, data: { user, message: 'Student account created.' } });
  })
);

router.patch(
  '/students/:id',
  validate({ params: idParamSchema, body: adminUpdateStudentSchema }),
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    const [[existing]] = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.status,
              sp.student_number, sp.program, sp.department, sp.year_of_study
       FROM users u JOIN student_profiles sp ON sp.user_id = u.id
       WHERE u.id = ? AND u.role = 'student' LIMIT 1`,
      [id]
    );
    if (!existing) throw new HttpError(404, 'Student not found.');

    const body = req.body;
    const values = {
      fullName: body.fullName ?? existing.full_name,
      email: body.email ?? existing.email,
      phone: body.phone === undefined ? existing.phone : body.phone || null,
      status: body.status ?? existing.status,
      studentNumber: body.studentNumber ?? existing.student_number,
      program: body.program ?? existing.program,
      department: body.department === undefined ? existing.department : body.department || null,
      yearOfStudy:
        body.yearOfStudy === undefined ? existing.year_of_study : body.yearOfStudy || null,
    };

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.query(
        `UPDATE users SET full_name = ?, email = ?, phone = ?, status = ? WHERE id = ?`,
        [values.fullName, values.email, values.phone, values.status, id]
      );
      await connection.query(
        `UPDATE student_profiles
         SET student_number = ?, program = ?, department = ?, year_of_study = ?
         WHERE user_id = ?`,
        [values.studentNumber, values.program, values.department, values.yearOfStudy, id]
      );
      await recordAudit(
        {
          actorId: req.user.id,
          action: 'STUDENT_UPDATED',
          entity: 'user',
          entityId: id,
          details: { changes: body },
          ip: req.ip,
        },
        connection
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    const user = await getUserById(id);
    res.json({ success: true, data: { user, message: 'Student updated.' } });
  })
);

router.post(
  '/students/:id/reset-password',
  validate({ params: idParamSchema, body: resetPasswordSchema }),
  asyncHandler(async (req, res) => {
    const [[student]] = await pool.query(
      `SELECT id FROM users WHERE id = ? AND role = 'student' LIMIT 1`,
      [req.params.id]
    );
    if (!student) throw new HttpError(404, 'Student not found.');
    const hash = await bcrypt.hash(req.body.newPassword, 12);
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, student.id]);
    await recordAudit({
      actorId: req.user.id,
      action: 'STUDENT_PASSWORD_RESET',
      entity: 'user',
      entityId: student.id,
      ip: req.ip,
    });
    res.json({ success: true, data: { message: 'Student password reset successfully.' } });
  })
);

router.get(
  '/staff',
  validate({ query: listQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery;
    const { page, limit, offset } = pagination(query, 10);
    const clauses = ["u.role = 'staff'"];
    const params = [];
    if (query.search) {
      clauses.push(
        '(u.full_name LIKE ? OR u.email LIKE ? OR stp.staff_number LIKE ? OR stp.restaurant_name LIKE ?)'
      );
      const term = `%${query.search}%`;
      params.push(term, term, term, term);
    }
    const where = clauses.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM users u
       JOIN staff_profiles stp ON stp.user_id = u.id WHERE ${where}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.status, u.created_at, u.last_login_at,
              stp.staff_number, stp.restaurant_name, stp.position
       FROM users u
       JOIN staff_profiles stp ON stp.user_id = u.id
       WHERE ${where}
       ORDER BY u.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const items = rows.map((row) => ({
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      phone: row.phone,
      status: row.status,
      createdAt: row.created_at,
      lastLoginAt: row.last_login_at,
      staffNumber: row.staff_number,
      restaurantName: row.restaurant_name,
      position: row.position,
    }));

    res.json({ success: true, data: paginated(items, countRow.total, { page, limit }) });
  })
);

router.post(
  '/staff',
  validate({ body: adminCreateStaffSchema }),
  asyncHandler(async (req, res) => {
    const user = await createStaffAccount(req.body, req.user, req.ip);
    res.status(201).json({ success: true, data: { user, message: 'Staff account created.' } });
  })
);

router.patch(
  '/staff/:id',
  validate({ params: idParamSchema, body: adminUpdateStaffSchema }),
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    const [[existing]] = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.status,
              stp.staff_number, stp.restaurant_name, stp.position
       FROM users u JOIN staff_profiles stp ON stp.user_id = u.id
       WHERE u.id = ? AND u.role = 'staff' LIMIT 1`,
      [id]
    );
    if (!existing) throw new HttpError(404, 'Staff member not found.');

    const body = req.body;
    const values = {
      fullName: body.fullName ?? existing.full_name,
      email: body.email ?? existing.email,
      phone: body.phone === undefined ? existing.phone : body.phone || null,
      status: body.status ?? existing.status,
      staffNumber: body.staffNumber ?? existing.staff_number,
      restaurantName: body.restaurantName ?? existing.restaurant_name,
      position: body.position === undefined ? existing.position : body.position || null,
    };

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.query(
        `UPDATE users SET full_name = ?, email = ?, phone = ?, status = ? WHERE id = ?`,
        [values.fullName, values.email, values.phone, values.status, id]
      );
      await connection.query(
        `UPDATE staff_profiles SET staff_number = ?, restaurant_name = ?, position = ?
         WHERE user_id = ?`,
        [values.staffNumber, values.restaurantName, values.position, id]
      );
      await recordAudit(
        {
          actorId: req.user.id,
          action: 'STAFF_UPDATED',
          entity: 'user',
          entityId: id,
          details: { changes: body },
          ip: req.ip,
        },
        connection
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    const user = await getUserById(id);
    res.json({ success: true, data: { user, message: 'Staff member updated.' } });
  })
);

router.post(
  '/staff/:id/reset-password',
  validate({ params: idParamSchema, body: resetPasswordSchema }),
  asyncHandler(async (req, res) => {
    const [[staff]] = await pool.query(
      `SELECT id FROM users WHERE id = ? AND role = 'staff' LIMIT 1`,
      [req.params.id]
    );
    if (!staff) throw new HttpError(404, 'Staff member not found.');
    const hash = await bcrypt.hash(req.body.newPassword, 12);
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, staff.id]);
    await recordAudit({
      actorId: req.user.id,
      action: 'STAFF_PASSWORD_RESET',
      entity: 'user',
      entityId: staff.id,
      ip: req.ip,
    });
    res.json({ success: true, data: { message: 'Staff password reset successfully.' } });
  })
);

router.get(
  '/stock-managers',
  validate({ query: listQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery;
    const { page, limit, offset } = pagination(query, 10);
    const clauses = ["u.role = 'stock_manager'"];
    const params = [];
    if (query.search) {
      clauses.push(
        '(u.full_name LIKE ? OR u.email LIKE ? OR stp.staff_number LIKE ? OR stp.restaurant_name LIKE ?)'
      );
      const term = `%${query.search}%`;
      params.push(term, term, term, term);
    }
    const where = clauses.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM users u
       JOIN staff_profiles stp ON stp.user_id = u.id WHERE ${where}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.status, u.created_at, u.last_login_at,
              stp.staff_number, stp.restaurant_name, stp.position
       FROM users u
       JOIN staff_profiles stp ON stp.user_id = u.id
       WHERE ${where}
       ORDER BY u.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    const items = rows.map((row) => ({
      id: row.id,
      fullName: row.full_name,
      email: row.email,
      phone: row.phone,
      status: row.status,
      createdAt: row.created_at,
      lastLoginAt: row.last_login_at,
      staffNumber: row.staff_number,
      restaurantName: row.restaurant_name,
      position: row.position,
    }));
    res.json({ success: true, data: paginated(items, countRow.total, { page, limit }) });
  })
);

router.post(
  '/stock-managers',
  validate({ body: adminCreateStockManagerSchema }),
  asyncHandler(async (req, res) => {
    const user = await createStockManagerAccount(req.body, req.user, req.ip);
    res
      .status(201)
      .json({ success: true, data: { user, message: 'Stock manager account created.' } });
  })
);

router.patch(
  '/stock-managers/:id',
  validate({ params: idParamSchema, body: adminUpdateStockManagerSchema }),
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    const [[existing]] = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.status,
              stp.staff_number, stp.restaurant_name, stp.position
       FROM users u JOIN staff_profiles stp ON stp.user_id = u.id
       WHERE u.id = ? AND u.role = 'stock_manager' LIMIT 1`,
      [id]
    );
    if (!existing) throw new HttpError(404, 'Stock manager not found.');

    const body = req.body;
    const values = {
      fullName: body.fullName ?? existing.full_name,
      email: body.email ?? existing.email,
      phone: body.phone === undefined ? existing.phone : body.phone || null,
      status: body.status ?? existing.status,
      staffNumber: body.staffNumber ?? existing.staff_number,
      restaurantName: body.restaurantName ?? existing.restaurant_name,
      position: body.position === undefined ? existing.position : body.position || null,
    };

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.query(
        `UPDATE users SET full_name = ?, email = ?, phone = ?, status = ? WHERE id = ?`,
        [values.fullName, values.email, values.phone, values.status, id]
      );
      await connection.query(
        `UPDATE staff_profiles SET staff_number = ?, restaurant_name = ?, position = ?
         WHERE user_id = ?`,
        [values.staffNumber, values.restaurantName, values.position, id]
      );
      await recordAudit(
        {
          actorId: req.user.id,
          action: 'STOCK_MANAGER_UPDATED',
          entity: 'user',
          entityId: id,
          details: { changes: body },
          ip: req.ip,
        },
        connection
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    const user = await getUserById(id);
    res.json({ success: true, data: { user, message: 'Stock manager updated.' } });
  })
);

router.post(
  '/stock-managers/:id/reset-password',
  validate({ params: idParamSchema, body: resetPasswordSchema }),
  asyncHandler(async (req, res) => {
    const [[manager]] = await pool.query(
      `SELECT id FROM users WHERE id = ? AND role = 'stock_manager' LIMIT 1`,
      [req.params.id]
    );
    if (!manager) throw new HttpError(404, 'Stock manager not found.');
    const hash = await bcrypt.hash(req.body.newPassword, 12);
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, manager.id]);
    await recordAudit({
      actorId: req.user.id,
      action: 'STOCK_MANAGER_PASSWORD_RESET',
      entity: 'user',
      entityId: manager.id,
      ip: req.ip,
    });
    res.json({ success: true, data: { message: 'Stock manager password reset successfully.' } });
  })
);

router.get(
  '/packages',
  asyncHandler(async (req, res) => {
    const today = todayKigali();
    const [rows] = await pool.query(
      `SELECT p.*,
              (SELECT COUNT(*) FROM subscriptions s
               WHERE s.package_id = p.id AND s.status = 'active'
                 AND s.start_date <= ? AND s.end_date >= ?) AS active_subscribers
       FROM meal_packages p
       ORDER BY p.active DESC, p.price ASC`,
      [today, today]
    );
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/packages',
  validate({ body: packageSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body;
    const [result] = await pool.query(
      `INSERT INTO meal_packages (name, description, meal_scope, price, duration_days, active)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        body.name,
        body.description || null,
        body.mealScope,
        body.price,
        body.durationDays,
        body.active === undefined ? 1 : body.active ? 1 : 0,
      ]
    );
    await recordAudit({
      actorId: req.user.id,
      action: 'PACKAGE_CREATED',
      entity: 'meal_package',
      entityId: result.insertId,
      details: body,
      ip: req.ip,
    });
    res.status(201).json({ success: true, data: { id: result.insertId, message: 'Package created.' } });
  })
);

router.patch(
  '/packages/:id',
  validate({ params: idParamSchema, body: packageUpdateSchema }),
  asyncHandler(async (req, res) => {
    const [[existing]] = await pool.query('SELECT * FROM meal_packages WHERE id = ?', [req.params.id]);
    if (!existing) throw new HttpError(404, 'Meal package not found.');
    const body = req.body;
    await pool.query(
      `UPDATE meal_packages SET name = ?, description = ?, meal_scope = ?, price = ?,
         duration_days = ?, active = ? WHERE id = ?`,
      [
        body.name ?? existing.name,
        body.description === undefined ? existing.description : body.description || null,
        body.mealScope ?? existing.meal_scope,
        body.price ?? existing.price,
        body.durationDays ?? existing.duration_days,
        body.active === undefined ? existing.active : body.active ? 1 : 0,
        req.params.id,
      ]
    );
    await recordAudit({
      actorId: req.user.id,
      action: 'PACKAGE_UPDATED',
      entity: 'meal_package',
      entityId: req.params.id,
      details: body,
      ip: req.ip,
    });
    res.json({ success: true, data: { message: 'Package updated.' } });
  })
);

router.delete(
  '/packages/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const [[existing]] = await pool.query('SELECT id FROM meal_packages WHERE id = ?', [req.params.id]);
    if (!existing) throw new HttpError(404, 'Meal package not found.');
    await pool.query('UPDATE meal_packages SET active = 0 WHERE id = ?', [req.params.id]);
    await recordAudit({
      actorId: req.user.id,
      action: 'PACKAGE_DEACTIVATED',
      entity: 'meal_package',
      entityId: req.params.id,
      ip: req.ip,
    });
    res.json({ success: true, data: { message: 'Package deactivated.' } });
  })
);

router.get(
  '/payments',
  validate({ query: paymentListQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery;
    const { page, limit, offset } = pagination(query, 12);
    const clauses = ['1 = 1'];
    const params = [];
    if (query.status) {
      clauses.push('pay.status = ?');
      params.push(query.status);
    }
    if (query.search) {
      clauses.push(
        '(u.full_name LIKE ? OR u.email LIKE ? OR sp.student_number LIKE ? OR pay.reference LIKE ?)'
      );
      const term = `%${query.search}%`;
      params.push(term, term, term, term);
    }
    const where = clauses.join(' AND ');

    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM payments pay
       JOIN users u ON u.id = pay.student_id
       LEFT JOIN student_profiles sp ON sp.user_id = u.id
       WHERE ${where}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT pay.id, pay.amount, pay.method, pay.reference, pay.status, pay.paid_at, pay.created_at,
              u.id AS student_id, u.full_name, sp.student_number, p.name AS package_name,
              rec.full_name AS recorded_by_name
       FROM payments pay
       JOIN users u ON u.id = pay.student_id
       LEFT JOIN student_profiles sp ON sp.user_id = u.id
       LEFT JOIN meal_packages p ON p.id = pay.package_id
       LEFT JOIN users rec ON rec.id = pay.recorded_by
       WHERE ${where}
       ORDER BY pay.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ success: true, data: paginated(rows, countRow.total, { page, limit }) });
  })
);

router.post(
  '/payments',
  validate({ body: paymentSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body;
    const today = todayKigali();
    const [[student]] = await pool.query(
      `SELECT id, full_name FROM users WHERE id = ? AND role = 'student' LIMIT 1`,
      [body.studentId]
    );
    if (!student) throw new HttpError(404, 'Student not found.');

    let pkg = null;
    if (body.packageId) {
      const [[found]] = await pool.query('SELECT * FROM meal_packages WHERE id = ?', [body.packageId]);
      if (!found) throw new HttpError(404, 'Meal package not found.');
      if (!found.active) throw new HttpError(400, 'This meal package is inactive.');
      pkg = found;
    }
    if (body.activateSubscription && body.status === 'completed' && !pkg) {
      throw new HttpError(400, 'Select a meal package to activate a subscription.');
    }

    const reference =
      body.reference ||
      `PAY-${Date.now().toString().slice(-7)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const paidAt = body.status === 'completed' ? toMysqlDateTime(new Date()) : null;
    const connection = await pool.getConnection();
    let paymentId;
    let subscriptionId = null;

    try {
      await connection.beginTransaction();
      const [result] = await connection.query(
        `INSERT INTO payments (student_id, package_id, amount, method, reference, status, paid_at, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          body.studentId,
          body.packageId || null,
          body.amount,
          body.method,
          reference,
          body.status,
          paidAt,
          req.user.id,
        ]
      );
      paymentId = result.insertId;

      if (body.activateSubscription && body.status === 'completed' && pkg) {
        await connection.query(
          `UPDATE subscriptions SET status = 'cancelled'
           WHERE student_id = ? AND status = 'active'`,
          [body.studentId]
        );
        const endDate = addDays(today, Number(pkg.duration_days) - 1);
        const [subResult] = await connection.query(
          `INSERT INTO subscriptions (student_id, package_id, start_date, end_date, status, created_by)
           VALUES (?, ?, ?, ?, 'active', ?)`,
          [body.studentId, pkg.id, today, endDate, req.user.id]
        );
        subscriptionId = subResult.insertId;
      }

      await recordAudit(
        {
          actorId: req.user.id,
          action: 'PAYMENT_RECORDED',
          entity: 'payment',
          entityId: paymentId,
          details: {
            studentId: body.studentId,
            amount: body.amount,
            method: body.method,
            reference,
            packageId: body.packageId || null,
            subscriptionId,
          },
          ip: req.ip,
        },
        connection
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    res.status(201).json({
      success: true,
      data: {
        id: paymentId,
        reference,
        subscriptionId,
        message: subscriptionId
          ? 'Payment recorded and meal subscription activated.'
          : 'Payment recorded.',
      },
    });
  })
);

router.get(
  '/meal-records',
  validate({ query: staffRecordsQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery;
    const { page, limit, offset } = pagination(query, 15);
    const clauses = ['1 = 1'];
    const params = [];
    if (query.date) {
      clauses.push('mr.meal_date = ?');
      params.push(query.date);
    }
    if (query.mealType) {
      clauses.push('mr.meal_type = ?');
      params.push(query.mealType);
    }
    if (query.search) {
      clauses.push('(u.full_name LIKE ? OR sp.student_number LIKE ? OR u.email LIKE ?)');
      const term = `%${query.search}%`;
      params.push(term, term, term);
    }
    const where = clauses.join(' AND ');

    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM meal_records mr
       JOIN users u ON u.id = mr.student_id
       LEFT JOIN student_profiles sp ON sp.user_id = u.id
       WHERE ${where}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT mr.id, mr.meal_type, mr.meal_date, mr.served_at,
              u.full_name, sp.student_number, sp.program,
              staff.full_name AS served_by_name
       FROM meal_records mr
       JOIN users u ON u.id = mr.student_id
       LEFT JOIN student_profiles sp ON sp.user_id = u.id
       LEFT JOIN users staff ON staff.id = mr.served_by
       WHERE ${where}
       ORDER BY mr.served_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ success: true, data: paginated(rows, countRow.total, { page, limit }) });
  })
);

router.get(
  '/meal-records/export',
  validate({ query: staffRecordsQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery;
    const clauses = ['1 = 1'];
    const params = [];
    if (query.date) {
      clauses.push('mr.meal_date = ?');
      params.push(query.date);
    }
    if (query.mealType) {
      clauses.push('mr.meal_type = ?');
      params.push(query.mealType);
    }
    if (query.search) {
      clauses.push('(u.full_name LIKE ? OR sp.student_number LIKE ?)');
      const term = `%${query.search}%`;
      params.push(term, term);
    }
    const [rows] = await pool.query(
      `SELECT mr.id, mr.meal_date, mr.meal_type, mr.served_at,
              u.full_name, sp.student_number, sp.program, staff.full_name AS served_by_name
       FROM meal_records mr
       JOIN users u ON u.id = mr.student_id
       LEFT JOIN student_profiles sp ON sp.user_id = u.id
       LEFT JOIN users staff ON staff.id = mr.served_by
       WHERE ${clauses.join(' AND ')}
       ORDER BY mr.served_at DESC LIMIT 5000`,
      params
    );

    const header = ['Record ID', 'Date', 'Meal', 'Served At', 'Student', 'Student Number', 'Program', 'Served By'];
    const lines = [header.join(',')];
    for (const row of rows) {
      lines.push(
        [
          row.id,
          row.meal_date,
          row.meal_type,
          row.served_at,
          row.full_name,
          row.student_number,
          row.program,
          row.served_by_name,
        ]
          .map(csvEscape)
          .join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="meal-records-${todayKigali()}.csv"`
    );
    res.send(lines.join('\r\n'));
  })
);

router.get(
  '/announcements',
  validate({ query: listQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery;
    const clauses = ['1 = 1'];
    const params = [];
    if (query.search) {
      clauses.push('(a.title LIKE ? OR a.body LIKE ?)');
      const term = `%${query.search}%`;
      params.push(term, term);
    }
    const [rows] = await pool.query(
      `SELECT a.*, u.full_name AS created_by_name
       FROM announcements a
       LEFT JOIN users u ON u.id = a.created_by
       WHERE ${clauses.join(' AND ')}
       ORDER BY a.created_at DESC LIMIT 100`,
      params
    );
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/announcements',
  validate({ body: announcementSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body;
    const [result] = await pool.query(
      `INSERT INTO announcements (title, body, audience, active, created_by)
       VALUES (?, ?, ?, ?, ?)`,
      [body.title, body.body, body.audience, body.active === false ? 0 : 1, req.user.id]
    );
    await recordAudit({
      actorId: req.user.id,
      action: 'ANNOUNCEMENT_CREATED',
      entity: 'announcement',
      entityId: result.insertId,
      details: { title: body.title, audience: body.audience },
      ip: req.ip,
    });
    res.status(201).json({ success: true, data: { id: result.insertId, message: 'Announcement published.' } });
  })
);

router.patch(
  '/announcements/:id',
  validate({ params: idParamSchema, body: announcementUpdateSchema }),
  asyncHandler(async (req, res) => {
    const [[existing]] = await pool.query('SELECT * FROM announcements WHERE id = ?', [req.params.id]);
    if (!existing) throw new HttpError(404, 'Announcement not found.');
    const body = req.body;
    await pool.query(
      `UPDATE announcements SET title = ?, body = ?, audience = ?, active = ? WHERE id = ?`,
      [
        body.title ?? existing.title,
        body.body ?? existing.body,
        body.audience ?? existing.audience,
        body.active === undefined ? existing.active : body.active ? 1 : 0,
        req.params.id,
      ]
    );
    await recordAudit({
      actorId: req.user.id,
      action: 'ANNOUNCEMENT_UPDATED',
      entity: 'announcement',
      entityId: req.params.id,
      details: body,
      ip: req.ip,
    });
    res.json({ success: true, data: { message: 'Announcement updated.' } });
  })
);

router.delete(
  '/announcements/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const [result] = await pool.query('DELETE FROM announcements WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) throw new HttpError(404, 'Announcement not found.');
    await recordAudit({
      actorId: req.user.id,
      action: 'ANNOUNCEMENT_DELETED',
      entity: 'announcement',
      entityId: req.params.id,
      ip: req.ip,
    });
    res.json({ success: true, data: { message: 'Announcement deleted.' } });
  })
);

router.get(
  '/knowledge',
  validate({ query: knowledgeListQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery;
    const clauses = ['1 = 1'];
    const params = [];
    if (query.category) {
      clauses.push('k.category = ?');
      params.push(query.category);
    }
    if (query.search) {
      clauses.push('(k.question LIKE ? OR k.answer_en LIKE ? OR k.keywords LIKE ? OR k.category LIKE ?)');
      const term = `%${query.search}%`;
      params.push(term, term, term, term);
    }
    const [rows] = await pool.query(
      `SELECT k.*, u.full_name AS updated_by_name
       FROM ai_knowledge k
       LEFT JOIN users u ON u.id = k.updated_by
       WHERE ${clauses.join(' AND ')}
       ORDER BY k.category ASC, k.updated_at DESC
       LIMIT 200`,
      params
    );
    const [categories] = await pool.query(
      `SELECT DISTINCT category FROM ai_knowledge ORDER BY category ASC`
    );
    res.json({
      success: true,
      data: { items: rows, categories: categories.map((row) => row.category) },
    });
  })
);

router.post(
  '/knowledge',
  validate({ body: knowledgeSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body;
    const [result] = await pool.query(
      `INSERT INTO ai_knowledge
        (category, question, answer_en, answer_rw, keywords, office_name, office_contact, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        body.category,
        body.question,
        body.answerEn,
        body.answerRw,
        body.keywords || '',
        body.officeName || null,
        body.officeContact || null,
        req.user.id,
      ]
    );
    await recordAudit({
      actorId: req.user.id,
      action: 'KNOWLEDGE_CREATED',
      entity: 'ai_knowledge',
      entityId: result.insertId,
      details: { category: body.category, question: body.question },
      ip: req.ip,
    });
    res.status(201).json({ success: true, data: { id: result.insertId, message: 'Knowledge entry created.' } });
  })
);

router.patch(
  '/knowledge/:id',
  validate({ params: idParamSchema, body: knowledgeUpdateSchema }),
  asyncHandler(async (req, res) => {
    const [[existing]] = await pool.query('SELECT * FROM ai_knowledge WHERE id = ?', [req.params.id]);
    if (!existing) throw new HttpError(404, 'Knowledge entry not found.');
    const body = req.body;
    await pool.query(
      `UPDATE ai_knowledge SET category = ?, question = ?, answer_en = ?, answer_rw = ?,
         keywords = ?, office_name = ?, office_contact = ?, updated_by = ? WHERE id = ?`,
      [
        body.category ?? existing.category,
        body.question ?? existing.question,
        body.answerEn ?? existing.answer_en,
        body.answerRw ?? existing.answer_rw,
        body.keywords === undefined ? existing.keywords : body.keywords || '',
        body.officeName === undefined ? existing.office_name : body.officeName || null,
        body.officeContact === undefined ? existing.office_contact : body.officeContact || null,
        req.user.id,
        req.params.id,
      ]
    );
    await recordAudit({
      actorId: req.user.id,
      action: 'KNOWLEDGE_UPDATED',
      entity: 'ai_knowledge',
      entityId: req.params.id,
      details: { fields: Object.keys(body) },
      ip: req.ip,
    });
    res.json({ success: true, data: { message: 'Knowledge entry updated.' } });
  })
);

router.delete(
  '/knowledge/:id',
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const [result] = await pool.query('DELETE FROM ai_knowledge WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) throw new HttpError(404, 'Knowledge entry not found.');
    await recordAudit({
      actorId: req.user.id,
      action: 'KNOWLEDGE_DELETED',
      entity: 'ai_knowledge',
      entityId: req.params.id,
      ip: req.ip,
    });
    res.json({ success: true, data: { message: 'Knowledge entry deleted.' } });
  })
);

router.get(
  '/audit-logs',
  validate({ query: auditQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery;
    const { page, limit, offset } = pagination(query, 20);
    const clauses = ['1 = 1'];
    const params = [];
    if (query.action) {
      clauses.push('a.action = ?');
      params.push(query.action);
    }
    if (query.search) {
      clauses.push('(a.action LIKE ? OR a.entity LIKE ? OR u.full_name LIKE ?)');
      const term = `%${query.search}%`;
      params.push(term, term, term);
    }
    const where = clauses.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id WHERE ${where}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT a.*, u.full_name AS actor_name, u.role AS actor_role
       FROM audit_logs a
       LEFT JOIN users u ON u.id = a.actor_id
       WHERE ${where}
       ORDER BY a.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    res.json({ success: true, data: paginated(rows, countRow.total, { page, limit }) });
  })
);

router.get(
  '/ai-queries',
  validate({ query: auditQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery;
    const { page, limit, offset } = pagination(query, 20);
    const [[countRow]] = await pool.query('SELECT COUNT(*) AS total FROM ai_queries');
    const [rows] = await pool.query(
      `SELECT aq.id, aq.question, aq.language, aq.created_at, aq.matched_knowledge_id,
              u.full_name AS student_name, k.question AS matched_question
       FROM ai_queries aq
       LEFT JOIN users u ON u.id = aq.student_id
       LEFT JOIN ai_knowledge k ON k.id = aq.matched_knowledge_id
       ORDER BY aq.created_at DESC
       LIMIT ? OFFSET ?`,
      [limit, offset]
    );
    res.json({ success: true, data: paginated(rows, countRow.total, { page, limit }) });
  })
);

module.exports = router;
