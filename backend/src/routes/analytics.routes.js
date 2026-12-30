const express = require('express');
const { pool } = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const { todayKigali, addDays } = require('../utils/dates');
const { reportQuerySchema } = require('../validators/schemas');

const router = express.Router();
router.use(authenticate, authorize('admin'));

const q = async (sql, params = []) => (await pool.query(sql, params))[0];

router.get(
  '/overview',
  validate({ query: reportQuerySchema }),
  asyncHandler(async (req, res) => {
    const today = todayKigali();
    const to = req.validatedQuery.to || today;
    const from = req.validatedQuery.from || addDays(to, -29);
    if (from > to) throw new HttpError(400, 'The start date must be before the end date.');

    const [
      revenueSummary,
      revenueByMethod,
      revenueByPackage,
      revenueTrendRows,
      subscriptionCounts,
      mealCounts,
      stockSpend,
      consumptionCost,
      wasteCost,
      stockValue,
      pendingPayments,
      topStudents,
      newStudents,
      purchasesByCategory,
    ] = await Promise.all([
      q(
        `SELECT COALESCE(SUM(amount), 0) AS total, COUNT(*) AS transactions
         FROM payments WHERE status = 'completed' AND DATE(paid_at) BETWEEN ? AND ?`,
        [from, to]
      ),
      q(
        `SELECT method, COUNT(*) AS transactions, COALESCE(SUM(amount), 0) AS total
         FROM payments WHERE status = 'completed' AND DATE(paid_at) BETWEEN ? AND ?
         GROUP BY method ORDER BY total DESC`,
        [from, to]
      ),
      q(
        `SELECT COALESCE(p.name, 'Unassigned') AS name, COUNT(pay.id) AS transactions,
                COALESCE(SUM(pay.amount), 0) AS total
         FROM payments pay LEFT JOIN meal_packages p ON p.id = pay.package_id
         WHERE pay.status = 'completed' AND DATE(pay.paid_at) BETWEEN ? AND ?
         GROUP BY p.id, p.name ORDER BY total DESC LIMIT 8`,
        [from, to]
      ),
      q(
        `SELECT DATE(paid_at) AS day, COALESCE(SUM(amount), 0) AS total
         FROM payments WHERE status = 'completed' AND DATE(paid_at) BETWEEN ? AND ?
         GROUP BY DATE(paid_at) ORDER BY day ASC`,
        [from, to]
      ),
      q(
        `SELECT
           COUNT(*) AS total,
           SUM(status = 'active') AS active,
           SUM(status = 'expired') AS expired,
           SUM(status = 'cancelled') AS cancelled
         FROM subscriptions`
      ),
      q(
        `SELECT meal_type, COUNT(*) AS count FROM meal_records
         WHERE meal_date BETWEEN ? AND ? GROUP BY meal_type`,
        [from, to]
      ),
      q(
        `SELECT COALESCE(SUM(total_amount), 0) AS total, COUNT(*) AS count
         FROM purchases WHERE status = 'received' AND purchase_date BETWEEN ? AND ?`,
        [from, to]
      ),
      q(
        `SELECT COALESCE(SUM(m.quantity * COALESCE(m.unit_cost, i.unit_cost)), 0) AS total
         FROM stock_movements m JOIN stock_items i ON i.id = m.item_id
         WHERE m.movement_type = 'consumption' AND DATE(m.created_at) BETWEEN ? AND ?`,
        [from, to]
      ),
      q(
        `SELECT COALESCE(SUM(m.quantity * i.unit_cost), 0) AS total
         FROM stock_movements m JOIN stock_items i ON i.id = m.item_id
         WHERE m.movement_type = 'waste' AND DATE(m.created_at) BETWEEN ? AND ?`,
        [from, to]
      ),
      q(`SELECT COALESCE(SUM(quantity * unit_cost), 0) AS total FROM stock_items WHERE active = 1`),
      q(
        `SELECT COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total FROM payments WHERE status = 'pending'`
      ),
      q(
        `SELECT u.full_name, sp.student_number, COUNT(pay.id) AS transactions,
                COALESCE(SUM(pay.amount), 0) AS total
         FROM payments pay
         JOIN users u ON u.id = pay.student_id
         LEFT JOIN student_profiles sp ON sp.user_id = u.id
         WHERE pay.status = 'completed' AND DATE(pay.paid_at) BETWEEN ? AND ?
         GROUP BY u.id, u.full_name, sp.student_number
         ORDER BY total DESC LIMIT 6`,
        [from, to]
      ),
      q(
        `SELECT COUNT(*) AS count FROM users
         WHERE role = 'student' AND DATE(created_at) BETWEEN ? AND ?`,
        [from, to]
      ),
      q(
        `SELECT COALESCE(c.name, 'Uncategorised') AS name, COALESCE(SUM(pi.line_total), 0) AS total
         FROM purchase_items pi
         JOIN purchases p ON p.id = pi.purchase_id
         JOIN stock_items i ON i.id = pi.item_id
         LEFT JOIN stock_categories c ON c.id = i.category_id
         WHERE p.status = 'received' AND p.purchase_date BETWEEN ? AND ?
         GROUP BY c.id, c.name ORDER BY total DESC`,
        [from, to]
      ),
    ]);

    const revenue = Number(revenueSummary[0].total);
    const cost = Number(consumptionCost[0].total);
    const lunch = mealCounts.find((row) => row.meal_type === 'lunch')?.count || 0;
    const dinner = mealCounts.find((row) => row.meal_type === 'dinner')?.count || 0;
    const totalMeals = Number(lunch) + Number(dinner);

    res.json({
      success: true,
      data: {
        range: { from, to },
        summary: {
          revenue,
          transactions: Number(revenueSummary[0].transactions),
          consumptionCost: cost,
          wasteCost: Number(wasteCost[0].total),
          grossMargin: revenue - cost,
          marginPercent: revenue > 0 ? Number((((revenue - cost) / revenue) * 100).toFixed(1)) : 0,
          stockValue: Number(stockValue[0].total),
          purchaseSpend: Number(stockSpend[0].total),
          purchaseCount: Number(stockSpend[0].count),
          pendingPayments: Number(pendingPayments[0].count),
          pendingValue: Number(pendingPayments[0].total),
          newStudents: Number(newStudents[0].count),
          meals: { lunch: Number(lunch), dinner: Number(dinner), total: totalMeals },
          costPerMeal: totalMeals > 0 ? Number((cost / totalMeals).toFixed(2)) : 0,
          revenuePerMeal: totalMeals > 0 ? Number((revenue / totalMeals).toFixed(2)) : 0,
        },
        revenueByMethod: revenueByMethod.map((row) => ({
          method: row.method,
          transactions: Number(row.transactions),
          total: Number(row.total),
        })),
        revenueByPackage: revenueByPackage.map((row) => ({
          name: row.name,
          transactions: Number(row.transactions),
          total: Number(row.total),
        })),
        revenueTrend: revenueTrendRows.map((row) => ({ date: row.day, total: Number(row.total) })),
        subscriptionCounts: {
          total: Number(subscriptionCounts[0].total),
          active: Number(subscriptionCounts[0].active),
          expired: Number(subscriptionCounts[0].expired),
          cancelled: Number(subscriptionCounts[0].cancelled),
        },
        purchasesByCategory: purchasesByCategory.map((row) => ({
          name: row.name,
          total: Number(row.total),
        })),
        topStudents: topStudents.map((row) => ({
          name: row.full_name,
          studentNumber: row.student_number,
          transactions: Number(row.transactions),
          total: Number(row.total),
        })),
      },
    });
  })
);

module.exports = router;
