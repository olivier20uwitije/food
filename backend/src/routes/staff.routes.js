const express = require('express');
const { pool } = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const { mealVerifyLimiter, backupCodeVerifyLimiter } = require('../middleware/rateLimits');
const { verifyMeal, verifyBackupCode } = require('../services/meal');
const { todayKigali, currentMealWindow } = require('../utils/dates');
const { pagination, paginated } = require('../utils/pagination');
const {
  verifyMealSchema,
  verifyBackupMealSchema,
  staffRecordsQuerySchema,
} = require('../validators/schemas');
const config = require('../config/env');

const router = express.Router();
router.use(authenticate, authorize('staff', 'admin'));

router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const today = todayKigali();
    const [[counts]] = await pool.query(
      `SELECT
         COUNT(*) AS total,
         SUM(meal_type = 'lunch') AS lunch,
         SUM(meal_type = 'dinner') AS dinner,
         COUNT(DISTINCT student_id) AS students
       FROM meal_records WHERE meal_date = ?`,
      [today]
    );

    const [recent] = await pool.query(
      `SELECT mr.id, mr.meal_type, mr.meal_date, mr.served_at,
              u.full_name, sp.student_number, sp.program
       FROM meal_records mr
       JOIN users u ON u.id = mr.student_id
       LEFT JOIN student_profiles sp ON sp.user_id = u.id
       WHERE mr.meal_date = ?
       ORDER BY mr.served_at DESC
       LIMIT 8`,
      [today]
    );

    res.json({
      success: true,
      data: {
        date: today,
        currentWindow: currentMealWindow(),
        enforceWindows: config.enforceMealWindows,
        counts: {
          total: Number(counts.total || 0),
          lunch: Number(counts.lunch || 0),
          dinner: Number(counts.dinner || 0),
          students: Number(counts.students || 0),
        },
        recent,
        staff: {
          restaurantName: req.user.restaurantName,
          staffNumber: req.user.staffNumber,
        },
      },
    });
  })
);

router.post(
  '/verify',
  mealVerifyLimiter,
  validate({ body: verifyMealSchema }),
  asyncHandler(async (req, res) => {
    const result = await verifyMeal({
      token: req.body.token,
      mealType: req.body.mealType,
      staffId: req.user.id,
      ip: req.ip,
    });
    res.json({ success: true, data: result });
  })
);

router.post(
  '/verify-backup',
  backupCodeVerifyLimiter,
  validate({ body: verifyBackupMealSchema }),
  asyncHandler(async (req, res) => {
    const result = await verifyBackupCode({
      studentNumber: req.body.studentNumber,
      code: req.body.code,
      mealType: req.body.mealType,
      staffId: req.user.id,
      ip: req.ip,
    });
    res.json({ success: true, data: result });
  })
);

router.get(
  '/records',
  validate({ query: staffRecordsQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery;
    const { page, limit, offset } = pagination(query, 12);
    const date = query.date || todayKigali();
    const clauses = ['mr.meal_date = ?'];
    const params = [date];

    if (query.mealType) {
      clauses.push('mr.meal_type = ?');
      params.push(query.mealType);
    }
    if (query.search) {
      clauses.push('(u.full_name LIKE ? OR sp.student_number LIKE ?)');
      const term = `%${query.search}%`;
      params.push(term, term);
    }

    const where = clauses.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM meal_records mr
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

    res.json({
      success: true,
      data: { ...paginated(rows, countRow.total, { page, limit }), date },
    });
  })
);

router.get(
  '/students',
  asyncHandler(async (req, res) => {
    const search = String(req.query.search || '').trim();
    const today = todayKigali();
    const term = `%${search}%`;
    const [rows] = await pool.query(
      `SELECT u.id, u.full_name, u.email, u.status,
              sp.student_number, sp.program, sp.department,
              ml.id AS lunch_id, md.id AS dinner_id,
              s.id AS subscription_id, s.end_date, p.name AS package_name, p.meal_scope
       FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       LEFT JOIN meal_records ml ON ml.student_id = u.id AND ml.meal_date = ? AND ml.meal_type = 'lunch'
       LEFT JOIN meal_records md ON md.student_id = u.id AND md.meal_date = ? AND md.meal_type = 'dinner'
       LEFT JOIN subscriptions s ON s.id = (
         SELECT s2.id FROM subscriptions s2
         WHERE s2.student_id = u.id AND s2.status = 'active'
           AND s2.start_date <= ? AND s2.end_date >= ?
         ORDER BY s2.end_date DESC LIMIT 1
       )
       LEFT JOIN meal_packages p ON p.id = s.package_id
       WHERE u.role = 'student' AND u.status = 'active'
         AND (? = '' OR u.full_name LIKE ? OR sp.student_number LIKE ? OR u.email LIKE ?)
       ORDER BY u.full_name ASC
       LIMIT 12`,
      [today, today, today, today, search, term, term, term]
    );

    res.json({
      success: true,
      data: rows.map((row) => ({
        id: row.id,
        fullName: row.full_name,
        email: row.email,
        studentNumber: row.student_number,
        program: row.program,
        department: row.department,
        subscription: row.subscription_id
          ? { packageName: row.package_name, mealScope: row.meal_scope, endDate: row.end_date }
          : null,
        todayMeals: [
          ...(row.lunch_id ? ['lunch'] : []),
          ...(row.dinner_id ? ['dinner'] : []),
        ],
      })),
    });
  })
);

router.get(
  '/config',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: {
        date: todayKigali(),
        currentWindow: currentMealWindow(),
        enforceWindows: config.enforceMealWindows,
      },
    });
  })
);

module.exports = router;
