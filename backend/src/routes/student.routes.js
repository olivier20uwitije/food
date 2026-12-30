const express = require('express');
const { pool } = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const { todayKigali, diffDaysInclusive, formatDateHuman } = require('../utils/dates');
const { getActiveSubscription, getMealsForDate, remainingMeals } = require('../services/meal');
const { pagination, paginated } = require('../utils/pagination');
const { recordAudit } = require('../services/audit');
const { updateProfileSchema, mealHistoryQuerySchema } = require('../validators/schemas');

const router = express.Router();
router.use(authenticate, authorize('student'));

router.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const today = todayKigali();
    const studentId = req.user.id;
    const subscription = await getActiveSubscription(studentId, today);
    const mealsToday = await getMealsForDate(studentId, today);
    const monthStart = `${today.slice(0, 7)}-01`;

    const [[totals]] = await pool.query(
      `SELECT
         COUNT(*) AS total_meals,
         SUM(meal_type = 'lunch') AS lunch_total,
         SUM(meal_type = 'dinner') AS dinner_total,
         SUM(meal_date >= ?) AS month_meals
       FROM meal_records WHERE student_id = ?`,
      [monthStart, studentId]
    );

    const [announcements] = await pool.query(
      `SELECT id, title, body, audience, created_at
       FROM announcements
       WHERE active = 1 AND audience IN ('all', 'students')
       ORDER BY created_at DESC LIMIT 3`
    );

    const [recentMeals] = await pool.query(
      `SELECT mr.id, mr.meal_type, mr.meal_date, mr.served_at, u.full_name AS served_by_name
       FROM meal_records mr
       LEFT JOIN users u ON u.id = mr.served_by
       WHERE mr.student_id = ?
       ORDER BY mr.meal_date DESC, mr.served_at DESC
       LIMIT 5`,
      [studentId]
    );

    res.json({
      success: true,
      data: {
        date: today,
        dateLabel: formatDateHuman(today),
        subscription,
        mealsToday,
        remainingMeals: remainingMeals(subscription, mealsToday),
        stats: {
          totalMeals: Number(totals.total_meals || 0),
          lunchTotal: Number(totals.lunch_total || 0),
          dinnerTotal: Number(totals.dinner_total || 0),
          monthMeals: Number(totals.month_meals || 0),
        },
        announcements,
        recentMeals,
      },
    });
  })
);

router.get(
  '/subscription',
  asyncHandler(async (req, res) => {
    const today = todayKigali();
    const active = await getActiveSubscription(req.user.id, today);
    const [history] = await pool.query(
      `SELECT s.id, s.start_date, s.end_date, s.status, p.name AS package_name,
              p.meal_scope, p.price, p.duration_days
       FROM subscriptions s
       JOIN meal_packages p ON p.id = s.package_id
       WHERE s.student_id = ?
       ORDER BY s.created_at DESC
       LIMIT 20`,
      [req.user.id]
    );
    res.json({ success: true, data: { active, history } });
  })
);

router.get(
  '/history',
  validate({ query: mealHistoryQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery;
    const { page, limit, offset } = pagination(query, 10);
    const clauses = ['mr.student_id = ?'];
    const params = [req.user.id];

    if (query.mealType) {
      clauses.push('mr.meal_type = ?');
      params.push(query.mealType);
    }
    if (query.from) {
      clauses.push('mr.meal_date >= ?');
      params.push(query.from);
    }
    if (query.to) {
      clauses.push('mr.meal_date <= ?');
      params.push(query.to);
    }

    const where = clauses.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM meal_records mr WHERE ${where}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT mr.id, mr.meal_type, mr.meal_date, mr.served_at,
              u.full_name AS served_by_name
       FROM meal_records mr
       LEFT JOIN users u ON u.id = mr.served_by
       WHERE ${where}
       ORDER BY mr.meal_date DESC, mr.served_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ success: true, data: paginated(rows, countRow.total, { page, limit }) });
  })
);

router.get(
  '/announcements',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      `SELECT id, title, body, audience, created_at
       FROM announcements
       WHERE active = 1 AND audience IN ('all', 'students')
       ORDER BY created_at DESC
       LIMIT 30`
    );
    res.json({ success: true, data: rows });
  })
);

router.get(
  '/payments',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      `SELECT pay.id, pay.amount, pay.method, pay.reference, pay.status, pay.paid_at,
              p.name AS package_name
       FROM payments pay
       LEFT JOIN meal_packages p ON p.id = pay.package_id
       WHERE pay.student_id = ?
       ORDER BY pay.created_at DESC
       LIMIT 30`,
      [req.user.id]
    );
    res.json({ success: true, data: rows });
  })
);

router.patch(
  '/profile',
  validate({ body: updateProfileSchema }),
  asyncHandler(async (req, res) => {
    await pool.query('UPDATE users SET phone = ? WHERE id = ?', [
      req.body.phone || null,
      req.user.id,
    ]);
    await recordAudit({
      actorId: req.user.id,
      action: 'PROFILE_UPDATED',
      entity: 'user',
      entityId: req.user.id,
      details: { fields: ['phone'] },
      ip: req.ip,
    });
    res.json({
      success: true,
      data: { message: 'Profile updated.', phone: req.body.phone || null },
    });
  })
);

router.get(
  '/meal-summary',
  asyncHandler(async (req, res) => {
    const today = todayKigali();
    const subscription = await getActiveSubscription(req.user.id, today);
    const meals = await getMealsForDate(req.user.id, today);
    res.json({
      success: true,
      data: {
        date: today,
        subscription,
        meals,
        remainingMeals: remainingMeals(subscription, meals),
        daysRemaining: subscription ? diffDaysInclusive(today, subscription.endDate) : 0,
      },
    });
  })
);

module.exports = router;
