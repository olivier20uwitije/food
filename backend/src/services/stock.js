const { pool } = require('../config/db');
const { todayKigali, addDays } = require('../utils/dates');

const EXPIRY_WARNING_DAYS = 7;

/**
 * Automatically deducts stock when a meal is served, based on the configured
 * consumption rules. Runs inside the caller's transaction so the meal record
 * and the stock movements commit together.
 */
async function applyMealConsumption(connection, { mealType, reference, userId }) {
  const [rules] = await connection.query(
    `SELECT id, item_id, quantity FROM consumption_rules
     WHERE active = 1 AND meal_type IN (?, 'all')`,
    [mealType]
  );
  if (!rules.length) return { applied: [], shortfall: 0 };

  const applied = [];
  let shortfall = 0;

  for (const rule of rules) {
    const [[item]] = await connection.query(
      `SELECT id, name, unit, quantity FROM stock_items WHERE id = ? FOR UPDATE`,
      [rule.item_id]
    );
    if (!item) continue;

    const available = Number(item.quantity);
    const required = Number(rule.quantity);
    const deducted = Math.min(available, required);
    if (required > available) shortfall += required - available;
    if (deducted <= 0) continue;

    const balance = available - deducted;
    await connection.query('UPDATE stock_items SET quantity = ? WHERE id = ?', [balance, item.id]);
    await connection.query(
      `INSERT INTO stock_movements
         (item_id, movement_type, quantity, balance_after, reference, reason, user_id)
       VALUES (?, 'consumption', ?, ?, ?, ?, ?)`,
      [item.id, deducted, balance, reference || null, `${mealType} service`, userId || null]
    );
    applied.push({ itemId: item.id, name: item.name, unit: item.unit, quantity: deducted, balance });
  }

  return { applied, shortfall: Number(shortfall.toFixed(3)) };
}

/**
 * Computes the live stock alerts used by dashboards and the alerts page.
 */
async function getAlerts(connection = pool) {
  const today = todayKigali();
  const warningDate = addDays(today, EXPIRY_WARNING_DAYS);

  const [rows] = await connection.query(
    `SELECT i.id, i.name, i.sku, i.unit, i.quantity, i.reorder_level, i.unit_cost,
            i.expiry_date, i.location, c.name AS category_name, s.name AS supplier_name
     FROM stock_items i
     LEFT JOIN stock_categories c ON c.id = i.category_id
     LEFT JOIN suppliers s ON s.id = i.supplier_id
     WHERE i.active = 1`
  );

  const outOfStock = [];
  const lowStock = [];
  const expiringSoon = [];
  const expired = [];

  for (const row of rows) {
    const quantity = Number(row.quantity);
    const reorder = Number(row.reorder_level);
    const item = {
      id: row.id,
      name: row.name,
      sku: row.sku,
      unit: row.unit,
      quantity,
      reorderLevel: reorder,
      unitCost: Number(row.unit_cost),
      value: Number((quantity * Number(row.unit_cost)).toFixed(2)),
      expiryDate: row.expiry_date,
      location: row.location,
      categoryName: row.category_name,
      supplierName: row.supplier_name,
    };

    if (quantity <= 0) outOfStock.push(item);
    else if (quantity <= reorder) lowStock.push(item);

    if (row.expiry_date) {
      if (row.expiry_date < today) expired.push(item);
      else if (row.expiry_date <= warningDate) expiringSoon.push(item);
    }
  }

  return {
    today,
    warningDays: EXPIRY_WARNING_DAYS,
    counts: {
      outOfStock: outOfStock.length,
      lowStock: lowStock.length,
      expiringSoon: expiringSoon.length,
      expired: expired.length,
    },
    outOfStock,
    lowStock,
    expiringSoon,
    expired,
  };
}

function movementSign(type) {
  return type === 'in' ? 1 : -1;
}

module.exports = { applyMealConsumption, getAlerts, movementSign, EXPIRY_WARNING_DAYS };
