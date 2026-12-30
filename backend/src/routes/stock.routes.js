const express = require('express');
const { pool } = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');
const validate = require('../middleware/validate');
const { authenticate, authorize } = require('../middleware/auth');
const { recordAudit } = require('../services/audit');
const { getAlerts, EXPIRY_WARNING_DAYS } = require('../services/stock');
const { todayKigali, addDays, toMysqlDateTime } = require('../utils/dates');
const { pagination, paginated } = require('../utils/pagination');
const {
  supplierSchema,
  supplierUpdateSchema,
  stockCategorySchema,
  stockItemSchema,
  stockItemUpdateSchema,
  stockMovementSchema,
  purchaseSchema,
  purchaseStatusSchema,
  consumptionRuleSchema,
  consumptionRuleUpdateSchema,
  stockListQuerySchema,
  movementQuerySchema,
  purchaseQuerySchema,
  stockReportQuerySchema,
  exportQuerySchema,
  idParamSchema,
} = require('../validators/schemas');

const router = express.Router();
router.use(authenticate);

const manage = authorize('stock_manager', 'admin');
const view = authorize('stock_manager', 'admin', 'staff');

const q = async (sql, params = []) => (await pool.query(sql, params))[0];

function csvEscape(value) {
  const stringValue = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(stringValue)) return `"${stringValue.replace(/"/g, '""')}"`;
  return stringValue;
}

function toCsv(header, rows) {
  const lines = [header.join(',')];
  for (const row of rows) lines.push(row.map(csvEscape).join(','));
  return lines.join('\r\n');
}

function statusOf(item) {
  const quantity = Number(item.quantity);
  const reorder = Number(item.reorder_level);
  if (quantity <= 0) return 'out';
  if (quantity <= reorder) return 'low';
  return 'in';
}

function serializeItem(row) {
  const quantity = Number(row.quantity);
  const unitCost = Number(row.unit_cost);
  return {
    id: row.id,
    name: row.name,
    sku: row.sku,
    categoryId: row.category_id,
    categoryName: row.category_name,
    supplierId: row.supplier_id,
    supplierName: row.supplier_name,
    unit: row.unit,
    quantity,
    reorderLevel: Number(row.reorder_level),
    unitCost,
    value: Number((quantity * unitCost).toFixed(2)),
    location: row.location,
    expiryDate: row.expiry_date,
    notes: row.notes,
    active: Boolean(row.active),
    status: statusOf(row),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------
router.get(
  '/dashboard',
  view,
  asyncHandler(async (req, res) => {
    const today = todayKigali();
    const month = today.slice(0, 7);
    const warningDate = addDays(today, EXPIRY_WARNING_DAYS);
    const trendStart = addDays(today, -13);

    const [
      totals,
      alertCounts,
      purchasesMonth,
      consumptionMonth,
      valueByCategory,
      trendRows,
      recentMovements,
      topConsumption,
      lowStockList,
    ] = await Promise.all([
      q(
        `SELECT COUNT(*) AS items,
                SUM(active = 1) AS active_items,
                COALESCE(SUM(active = 1 AND quantity * unit_cost), 0) AS stock_value,
                COALESCE(SUM(active = 1 AND quantity > 0 AND quantity <= reorder_level), 0) AS low_stock,
                COALESCE(SUM(active = 1 AND quantity <= 0), 0) AS out_of_stock
         FROM stock_items`
      ),
      q(
        `SELECT
           COALESCE(SUM(active = 1 AND expiry_date IS NOT NULL AND expiry_date < ?), 0) AS expired,
           COALESCE(SUM(active = 1 AND expiry_date IS NOT NULL AND expiry_date >= ? AND expiry_date <= ?), 0) AS expiring
         FROM stock_items`,
        [today, today, warningDate]
      ),
      q(
        `SELECT COUNT(*) AS count, COALESCE(SUM(total_amount), 0) AS total
         FROM purchases WHERE status = 'received' AND DATE_FORMAT(purchase_date, '%Y-%m') = ?`,
        [month]
      ),
      q(
        `SELECT COALESCE(SUM(quantity), 0) AS quantity, COALESCE(SUM(quantity * COALESCE(unit_cost, 0)), 0) AS value
         FROM stock_movements
         WHERE movement_type = 'consumption' AND DATE_FORMAT(created_at, '%Y-%m') = ?`,
        [month]
      ),
      q(
        `SELECT COALESCE(c.name, 'Uncategorised') AS name,
                COUNT(i.id) AS items,
                COALESCE(SUM(i.quantity * i.unit_cost), 0) AS value
         FROM stock_items i
         LEFT JOIN stock_categories c ON c.id = i.category_id
         WHERE i.active = 1
         GROUP BY c.id, c.name
         ORDER BY value DESC`
      ),
      q(
        `SELECT DATE(created_at) AS day, COALESCE(SUM(quantity), 0) AS quantity
         FROM stock_movements
         WHERE movement_type = 'consumption' AND DATE(created_at) BETWEEN ? AND ?
         GROUP BY DATE(created_at) ORDER BY day ASC`,
        [trendStart, today]
      ),
      q(
        `SELECT m.id, m.movement_type, m.quantity, m.balance_after, m.reference, m.created_at,
                i.name AS item_name, i.unit, u.full_name AS user_name
         FROM stock_movements m
         JOIN stock_items i ON i.id = m.item_id
         LEFT JOIN users u ON u.id = m.user_id
         ORDER BY m.created_at DESC LIMIT 8`
      ),
      q(
        `SELECT i.name, i.unit, COALESCE(SUM(m.quantity), 0) AS quantity
         FROM stock_movements m
         JOIN stock_items i ON i.id = m.item_id
         WHERE m.movement_type = 'consumption' AND m.created_at >= ?
         GROUP BY i.id, i.name, i.unit
         ORDER BY quantity DESC LIMIT 5`,
        [addDays(today, -29)]
      ),
      q(
        `SELECT id, name, sku, unit, quantity, reorder_level FROM stock_items
         WHERE active = 1 AND quantity <= reorder_level
         ORDER BY (quantity <= 0) DESC, quantity ASC LIMIT 8`
      ),
    ]);

    const trendMap = new Map();
    for (let i = 13; i >= 0; i -= 1) {
      const day = addDays(today, -i);
      trendMap.set(day, { date: day, quantity: 0 });
    }
    for (const row of trendRows) {
      const entry = trendMap.get(row.day);
      if (entry) entry.quantity = Number(row.quantity);
    }

    res.json({
      success: true,
      data: {
        today,
        counts: {
          items: Number(totals[0].items),
          activeItems: Number(totals[0].active_items),
          stockValue: Number(totals[0].stock_value),
          lowStock: Number(totals[0].low_stock),
          outOfStock: Number(totals[0].out_of_stock),
          expiring: Number(alertCounts[0].expiring),
          expired: Number(alertCounts[0].expired),
          purchasesThisMonth: Number(purchasesMonth[0].count),
          purchasesValueThisMonth: Number(purchasesMonth[0].total),
          consumptionThisMonth: Number(consumptionMonth[0].quantity),
          consumptionValueThisMonth: Number(consumptionMonth[0].value),
        },
        valueByCategory: valueByCategory.map((row) => ({
          name: row.name,
          items: Number(row.items),
          value: Number(row.value),
        })),
        consumptionTrend: Array.from(trendMap.values()),
        recentMovements,
        topConsumption: topConsumption.map((row) => ({
          name: row.name,
          unit: row.unit,
          quantity: Number(row.quantity),
        })),
        lowStockList: lowStockList.map((row) => ({
          id: row.id,
          name: row.name,
          sku: row.sku,
          unit: row.unit,
          quantity: Number(row.quantity),
          reorderLevel: Number(row.reorder_level),
        })),
      },
    });
  })
);

// ---------------------------------------------------------------------------
// Alerts
// ---------------------------------------------------------------------------
router.get(
  '/alerts',
  view,
  asyncHandler(async (req, res) => {
    const alerts = await getAlerts();
    res.json({ success: true, data: alerts });
  })
);

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------
router.get(
  '/categories',
  view,
  asyncHandler(async (req, res) => {
    const rows = await q(
      `SELECT c.id, c.name, c.description, c.created_at,
              COUNT(i.id) AS item_count,
              COALESCE(SUM(i.quantity * i.unit_cost), 0) AS stock_value
       FROM stock_categories c
       LEFT JOIN stock_items i ON i.category_id = c.id
       GROUP BY c.id
       ORDER BY c.name ASC`
    );
    res.json({
      success: true,
      data: rows.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description,
        itemCount: Number(row.item_count),
        stockValue: Number(row.stock_value),
        createdAt: row.created_at,
      })),
    });
  })
);

router.post(
  '/categories',
  manage,
  validate({ body: stockCategorySchema }),
  asyncHandler(async (req, res) => {
    const [result] = await pool.query(
      `INSERT INTO stock_categories (name, description) VALUES (?, ?)`,
      [req.body.name, req.body.description || null]
    );
    await recordAudit({
      actorId: req.user.id,
      action: 'STOCK_CATEGORY_CREATED',
      entity: 'stock_category',
      entityId: result.insertId,
      details: req.body,
      ip: req.ip,
    });
    res.status(201).json({ success: true, data: { id: result.insertId, message: 'Category created.' } });
  })
);

router.patch(
  '/categories/:id',
  manage,
  validate({ params: idParamSchema, body: stockCategorySchema.partial() }),
  asyncHandler(async (req, res) => {
    const [[existing]] = await pool.query('SELECT * FROM stock_categories WHERE id = ?', [req.params.id]);
    if (!existing) throw new HttpError(404, 'Category not found.');
    await pool.query('UPDATE stock_categories SET name = ?, description = ? WHERE id = ?', [
      req.body.name ?? existing.name,
      req.body.description === undefined ? existing.description : req.body.description || null,
      req.params.id,
    ]);
    res.json({ success: true, data: { message: 'Category updated.' } });
  })
);

router.delete(
  '/categories/:id',
  manage,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const [result] = await pool.query('DELETE FROM stock_categories WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) throw new HttpError(404, 'Category not found.');
    res.json({ success: true, data: { message: 'Category deleted.' } });
  })
);

// ---------------------------------------------------------------------------
// Suppliers
// ---------------------------------------------------------------------------
router.get(
  '/suppliers',
  view,
  validate({ query: stockListQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery;
    const { page, limit, offset } = pagination(query, 12);
    const clauses = ['1 = 1'];
    const params = [];
    if (query.search) {
      clauses.push('(s.name LIKE ? OR s.contact_person LIKE ? OR s.phone LIKE ? OR s.email LIKE ?)');
      const term = `%${query.search}%`;
      params.push(term, term, term, term);
    }
    const where = clauses.join(' AND ');
    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM suppliers s WHERE ${where}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT s.*,
              (SELECT COUNT(*) FROM stock_items i WHERE i.supplier_id = s.id) AS item_count,
              (SELECT COUNT(*) FROM purchases p WHERE p.supplier_id = s.id) AS purchase_count,
              (SELECT COALESCE(SUM(p.total_amount), 0) FROM purchases p
                 WHERE p.supplier_id = s.id AND p.status = 'received') AS total_spend
       FROM suppliers s
       WHERE ${where}
       ORDER BY s.active DESC, s.name ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    const items = rows.map((row) => ({
      id: row.id,
      name: row.name,
      contactPerson: row.contact_person,
      phone: row.phone,
      email: row.email,
      address: row.address,
      category: row.category,
      notes: row.notes,
      active: Boolean(row.active),
      itemCount: Number(row.item_count),
      purchaseCount: Number(row.purchase_count),
      totalSpend: Number(row.total_spend),
      createdAt: row.created_at,
    }));
    res.json({ success: true, data: paginated(items, countRow.total, { page, limit }) });
  })
);

router.post(
  '/suppliers',
  manage,
  validate({ body: supplierSchema }),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const [result] = await pool.query(
      `INSERT INTO suppliers (name, contact_person, phone, email, address, category, notes, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        b.name,
        b.contactPerson || null,
        b.phone || null,
        b.email || null,
        b.address || null,
        b.category || null,
        b.notes || null,
        b.active === false ? 0 : 1,
      ]
    );
    await recordAudit({
      actorId: req.user.id,
      action: 'SUPPLIER_CREATED',
      entity: 'supplier',
      entityId: result.insertId,
      details: { name: b.name },
      ip: req.ip,
    });
    res.status(201).json({ success: true, data: { id: result.insertId, message: 'Supplier created.' } });
  })
);

router.patch(
  '/suppliers/:id',
  manage,
  validate({ params: idParamSchema, body: supplierUpdateSchema }),
  asyncHandler(async (req, res) => {
    const [[existing]] = await pool.query('SELECT * FROM suppliers WHERE id = ?', [req.params.id]);
    if (!existing) throw new HttpError(404, 'Supplier not found.');
    const b = req.body;
    await pool.query(
      `UPDATE suppliers SET name = ?, contact_person = ?, phone = ?, email = ?, address = ?,
         category = ?, notes = ?, active = ? WHERE id = ?`,
      [
        b.name ?? existing.name,
        b.contactPerson === undefined ? existing.contact_person : b.contactPerson || null,
        b.phone === undefined ? existing.phone : b.phone || null,
        b.email === undefined ? existing.email : b.email || null,
        b.address === undefined ? existing.address : b.address || null,
        b.category === undefined ? existing.category : b.category || null,
        b.notes === undefined ? existing.notes : b.notes || null,
        b.active === undefined ? existing.active : b.active ? 1 : 0,
        req.params.id,
      ]
    );
    await recordAudit({
      actorId: req.user.id,
      action: 'SUPPLIER_UPDATED',
      entity: 'supplier',
      entityId: req.params.id,
      details: { fields: Object.keys(b) },
      ip: req.ip,
    });
    res.json({ success: true, data: { message: 'Supplier updated.' } });
  })
);

router.delete(
  '/suppliers/:id',
  manage,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const [result] = await pool.query('DELETE FROM suppliers WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) throw new HttpError(404, 'Supplier not found.');
    res.json({ success: true, data: { message: 'Supplier deleted.' } });
  })
);

// ---------------------------------------------------------------------------
// Stock items
// ---------------------------------------------------------------------------
router.get(
  '/items',
  view,
  validate({ query: stockListQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery;
    const { page, limit, offset } = pagination(query, 12);
    const today = todayKigali();
    const warningDate = addDays(today, EXPIRY_WARNING_DAYS);
    const clauses = ['1 = 1'];
    const params = [];

    if (query.search) {
      clauses.push('(i.name LIKE ? OR i.sku LIKE ? OR i.location LIKE ?)');
      const term = `%${query.search}%`;
      params.push(term, term, term);
    }
    if (query.categoryId) {
      clauses.push('i.category_id = ?');
      params.push(query.categoryId);
    }
    if (query.supplierId) {
      clauses.push('i.supplier_id = ?');
      params.push(query.supplierId);
    }
    if (query.status === 'low') clauses.push('i.quantity > 0 AND i.quantity <= i.reorder_level');
    if (query.status === 'out') clauses.push('i.quantity <= 0');
    if (query.status === 'in') clauses.push('i.quantity > i.reorder_level');
    if (query.status === 'expiring') {
      clauses.push('i.expiry_date IS NOT NULL AND i.expiry_date >= ? AND i.expiry_date <= ?');
      params.push(today, warningDate);
    }
    if (query.status === 'expired') {
      clauses.push('i.expiry_date IS NOT NULL AND i.expiry_date < ?');
      params.push(today);
    }

    const sortMap = {
      name: 'i.name ASC',
      quantity: 'i.quantity ASC',
      value: 'i.quantity * i.unit_cost DESC',
      expiry: 'i.expiry_date IS NULL, i.expiry_date ASC',
    };
    const orderBy = sortMap[query.sort] || 'i.name ASC';
    const where = clauses.join(' AND ');

    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM stock_items i WHERE ${where}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT i.*, c.name AS category_name, s.name AS supplier_name
       FROM stock_items i
       LEFT JOIN stock_categories c ON c.id = i.category_id
       LEFT JOIN suppliers s ON s.id = i.supplier_id
       WHERE ${where}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({
      success: true,
      data: paginated(rows.map(serializeItem), countRow.total, { page, limit }),
    });
  })
);

router.post(
  '/items',
  manage,
  validate({ body: stockItemSchema }),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const [result] = await pool.query(
      `INSERT INTO stock_items
        (name, sku, category_id, supplier_id, unit, quantity, reorder_level, unit_cost, location, expiry_date, notes, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        b.name,
        b.sku,
        b.categoryId || null,
        b.supplierId || null,
        b.unit,
        b.quantity || 0,
        b.reorderLevel || 0,
        b.unitCost || 0,
        b.location || null,
        b.expiryDate || null,
        b.notes || null,
        b.active === false ? 0 : 1,
      ]
    );
    if (b.quantity && Number(b.quantity) > 0) {
      await pool.query(
        `INSERT INTO stock_movements (item_id, movement_type, quantity, balance_after, unit_cost, expiry_date, reference, reason, user_id)
         VALUES (?, 'in', ?, ?, ?, ?, 'OPENING', 'Opening balance', ?)`,
        [result.insertId, b.quantity, b.quantity, b.unitCost || 0, b.expiryDate || null, req.user.id]
      );
    }
    await recordAudit({
      actorId: req.user.id,
      action: 'STOCK_ITEM_CREATED',
      entity: 'stock_item',
      entityId: result.insertId,
      details: { name: b.name, sku: b.sku },
      ip: req.ip,
    });
    res.status(201).json({ success: true, data: { id: result.insertId, message: 'Stock item created.' } });
  })
);

router.get(
  '/items/:id',
  view,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const [[row]] = await pool.query(
      `SELECT i.*, c.name AS category_name, s.name AS supplier_name
       FROM stock_items i
       LEFT JOIN stock_categories c ON c.id = i.category_id
       LEFT JOIN suppliers s ON s.id = i.supplier_id
       WHERE i.id = ? LIMIT 1`,
      [req.params.id]
    );
    if (!row) throw new HttpError(404, 'Stock item not found.');

    const [movements] = await pool.query(
      `SELECT m.id, m.movement_type, m.quantity, m.balance_after, m.unit_cost, m.expiry_date,
              m.reference, m.reason, m.created_at, u.full_name AS user_name
       FROM stock_movements m
       LEFT JOIN users u ON u.id = m.user_id
       WHERE m.item_id = ?
       ORDER BY m.created_at DESC LIMIT 25`,
      [req.params.id]
    );
    const [rules] = await pool.query(
      `SELECT id, meal_type, quantity, active FROM consumption_rules WHERE item_id = ?`,
      [req.params.id]
    );

    res.json({
      success: true,
      data: { item: serializeItem(row), movements, consumptionRules: rules },
    });
  })
);

router.patch(
  '/items/:id',
  manage,
  validate({ params: idParamSchema, body: stockItemUpdateSchema }),
  asyncHandler(async (req, res) => {
    const [[existing]] = await pool.query('SELECT * FROM stock_items WHERE id = ?', [req.params.id]);
    if (!existing) throw new HttpError(404, 'Stock item not found.');
    const b = req.body;
    await pool.query(
      `UPDATE stock_items SET name = ?, sku = ?, category_id = ?, supplier_id = ?, unit = ?,
         reorder_level = ?, unit_cost = ?, location = ?, expiry_date = ?, notes = ?, active = ?
       WHERE id = ?`,
      [
        b.name ?? existing.name,
        b.sku ?? existing.sku,
        b.categoryId === undefined ? existing.category_id : b.categoryId || null,
        b.supplierId === undefined ? existing.supplier_id : b.supplierId || null,
        b.unit ?? existing.unit,
        b.reorderLevel ?? existing.reorder_level,
        b.unitCost ?? existing.unit_cost,
        b.location === undefined ? existing.location : b.location || null,
        b.expiryDate === undefined ? existing.expiry_date : b.expiryDate || null,
        b.notes === undefined ? existing.notes : b.notes || null,
        b.active === undefined ? existing.active : b.active ? 1 : 0,
        req.params.id,
      ]
    );
    await recordAudit({
      actorId: req.user.id,
      action: 'STOCK_ITEM_UPDATED',
      entity: 'stock_item',
      entityId: req.params.id,
      details: { fields: Object.keys(b) },
      ip: req.ip,
    });
    res.json({ success: true, data: { message: 'Stock item updated.' } });
  })
);

router.delete(
  '/items/:id',
  manage,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const [result] = await pool.query('DELETE FROM stock_items WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) throw new HttpError(404, 'Stock item not found.');
    await recordAudit({
      actorId: req.user.id,
      action: 'STOCK_ITEM_DELETED',
      entity: 'stock_item',
      entityId: req.params.id,
      ip: req.ip,
    });
    res.json({ success: true, data: { message: 'Stock item deleted.' } });
  })
);

// ---------------------------------------------------------------------------
// Stock movements (stock in / out / adjustment / waste)
// ---------------------------------------------------------------------------
router.get(
  '/movements',
  view,
  validate({ query: movementQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery;
    const { page, limit, offset } = pagination(query, 15);
    const clauses = ['1 = 1'];
    const params = [];
    if (query.itemId) {
      clauses.push('m.item_id = ?');
      params.push(query.itemId);
    }
    if (query.type) {
      clauses.push('m.movement_type = ?');
      params.push(query.type);
    }
    if (query.from) {
      clauses.push('DATE(m.created_at) >= ?');
      params.push(query.from);
    }
    if (query.to) {
      clauses.push('DATE(m.created_at) <= ?');
      params.push(query.to);
    }
    if (query.search) {
      clauses.push('(i.name LIKE ? OR m.reference LIKE ? OR m.reason LIKE ?)');
      const term = `%${query.search}%`;
      params.push(term, term, term);
    }
    const where = clauses.join(' AND ');

    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM stock_movements m JOIN stock_items i ON i.id = m.item_id WHERE ${where}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT m.id, m.movement_type, m.quantity, m.balance_after, m.unit_cost, m.expiry_date,
              m.reference, m.reason, m.created_at,
              i.id AS item_id, i.name AS item_name, i.unit, u.full_name AS user_name
       FROM stock_movements m
       JOIN stock_items i ON i.id = m.item_id
       LEFT JOIN users u ON u.id = m.user_id
       WHERE ${where}
       ORDER BY m.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ success: true, data: paginated(rows, countRow.total, { page, limit }) });
  })
);

router.post(
  '/movements',
  manage,
  validate({ body: stockMovementSchema }),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [[item]] = await connection.query(
        'SELECT * FROM stock_items WHERE id = ? FOR UPDATE',
        [b.itemId]
      );
      if (!item) throw new HttpError(404, 'Stock item not found.');

      const current = Number(item.quantity);
      let balanceAfter;
      let recorded = Number(b.quantity);

      if (b.movementType === 'in') {
        balanceAfter = current + Number(b.quantity);
      } else if (b.movementType === 'adjustment') {
        balanceAfter = Number(b.quantity);
        recorded = Math.abs(balanceAfter - current);
      } else {
        balanceAfter = current - Number(b.quantity);
        if (balanceAfter < 0) {
          throw new HttpError(409, `Only ${current} ${item.unit} of ${item.name} is in stock.`);
        }
      }

      const unitCost = b.unitCost === undefined ? null : b.unitCost;
      const expiryDate = b.expiryDate || null;

      await connection.query('UPDATE stock_items SET quantity = ? WHERE id = ?', [
        balanceAfter,
        item.id,
      ]);

      if (b.movementType === 'in') {
        const updateFields = [];
        const updateParams = [];
        if (b.unitCost !== undefined) {
          updateFields.push('unit_cost = ?');
          updateParams.push(b.unitCost);
        }
        if (expiryDate) {
          updateFields.push('expiry_date = ?');
          updateParams.push(expiryDate);
        }
        if (updateFields.length) {
          updateParams.push(item.id);
          await connection.query(
            `UPDATE stock_items SET ${updateFields.join(', ')} WHERE id = ?`,
            updateParams
          );
        }
      }

      const [result] = await connection.query(
        `INSERT INTO stock_movements
           (item_id, movement_type, quantity, balance_after, unit_cost, expiry_date, reference, reason, user_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          item.id,
          b.movementType,
          recorded,
          balanceAfter,
          unitCost,
          expiryDate,
          b.reference || null,
          b.reason || null,
          req.user.id,
        ]
      );

      await recordAudit(
        {
          actorId: req.user.id,
          action: `STOCK_${b.movementType.toUpperCase()}`,
          entity: 'stock_item',
          entityId: item.id,
          details: { quantity: recorded, balanceAfter, reference: b.reference || null },
          ip: req.ip,
        },
        connection
      );
      await connection.commit();

      res.status(201).json({
        success: true,
        data: { id: result.insertId, balanceAfter, message: 'Stock movement recorded.' },
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  })
);

// ---------------------------------------------------------------------------
// Purchases
// ---------------------------------------------------------------------------
async function applyPurchaseStock(connection, purchaseId, userId) {
  const [[existing]] = await connection.query(
    `SELECT COUNT(*) AS count FROM stock_movements WHERE purchase_id = ? AND movement_type = 'in'`,
    [purchaseId]
  );
  if (Number(existing.count) > 0) return;

  const [items] = await connection.query(
    `SELECT pi.item_id, pi.quantity, pi.unit_cost, pi.expiry_date FROM purchase_items pi WHERE pi.purchase_id = ?`,
    [purchaseId]
  );
  const [[purchase]] = await connection.query(
    'SELECT invoice_number FROM purchases WHERE id = ?',
    [purchaseId]
  );

  for (const line of items) {
    const [[item]] = await connection.query(
      'SELECT * FROM stock_items WHERE id = ? FOR UPDATE',
      [line.item_id]
    );
    if (!item) continue;
    const balance = Number(item.quantity) + Number(line.quantity);
    await connection.query('UPDATE stock_items SET quantity = ? WHERE id = ?', [balance, item.id]);

    const updateFields = ['unit_cost = ?'];
    const updateParams = [line.unit_cost];
    if (line.expiry_date) {
      updateFields.push('expiry_date = ?');
      updateParams.push(line.expiry_date);
    }
    updateParams.push(item.id);
    await connection.query(
      `UPDATE stock_items SET ${updateFields.join(', ')} WHERE id = ?`,
      updateParams
    );

    await connection.query(
      `INSERT INTO stock_movements
         (item_id, movement_type, quantity, balance_after, unit_cost, expiry_date, reference, reason, purchase_id, user_id)
       VALUES (?, 'in', ?, ?, ?, ?, ?, 'Purchase received', ?, ?)`,
      [
        item.id,
        line.quantity,
        balance,
        line.unit_cost,
        line.expiry_date,
        purchase?.invoice_number || `PO-${purchaseId}`,
        purchaseId,
        userId,
      ]
    );
  }
}

router.get(
  '/purchases',
  view,
  validate({ query: purchaseQuerySchema }),
  asyncHandler(async (req, res) => {
    const query = req.validatedQuery;
    const { page, limit, offset } = pagination(query, 12);
    const clauses = ['1 = 1'];
    const params = [];
    if (query.status) {
      clauses.push('p.status = ?');
      params.push(query.status);
    }
    if (query.supplierId) {
      clauses.push('p.supplier_id = ?');
      params.push(query.supplierId);
    }
    if (query.from) {
      clauses.push('p.purchase_date >= ?');
      params.push(query.from);
    }
    if (query.to) {
      clauses.push('p.purchase_date <= ?');
      params.push(query.to);
    }
    if (query.search) {
      clauses.push('(p.invoice_number LIKE ? OR s.name LIKE ? OR p.notes LIKE ?)');
      const term = `%${query.search}%`;
      params.push(term, term, term);
    }
    const where = clauses.join(' AND ');

    const [[countRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id WHERE ${where}`,
      params
    );
    const [rows] = await pool.query(
      `SELECT p.*, s.name AS supplier_name, u.full_name AS recorded_by_name,
              (SELECT COUNT(*) FROM purchase_items pi WHERE pi.purchase_id = p.id) AS line_count
       FROM purchases p
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       LEFT JOIN users u ON u.id = p.recorded_by
       WHERE ${where}
       ORDER BY p.purchase_date DESC, p.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    const items = rows.map((row) => ({
      id: row.id,
      supplierId: row.supplier_id,
      supplierName: row.supplier_name,
      invoiceNumber: row.invoice_number,
      purchaseDate: row.purchase_date,
      status: row.status,
      totalAmount: Number(row.total_amount),
      notes: row.notes,
      lineCount: Number(row.line_count),
      recordedByName: row.recorded_by_name,
      createdAt: row.created_at,
    }));
    res.json({ success: true, data: paginated(items, countRow.total, { page, limit }) });
  })
);

router.get(
  '/purchases/:id',
  view,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const [[purchase]] = await pool.query(
      `SELECT p.*, s.name AS supplier_name, u.full_name AS recorded_by_name
       FROM purchases p
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       LEFT JOIN users u ON u.id = p.recorded_by
       WHERE p.id = ? LIMIT 1`,
      [req.params.id]
    );
    if (!purchase) throw new HttpError(404, 'Purchase not found.');
    const [items] = await pool.query(
      `SELECT pi.*, i.name AS item_name, i.unit FROM purchase_items pi
       JOIN stock_items i ON i.id = pi.item_id WHERE pi.purchase_id = ?`,
      [req.params.id]
    );
    res.json({ success: true, data: { purchase, items } });
  })
);

router.post(
  '/purchases',
  manage,
  validate({ body: purchaseSchema }),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const total = b.items.reduce((sum, line) => sum + Number(line.quantity) * Number(line.unitCost), 0);
      const [result] = await connection.query(
        `INSERT INTO purchases (supplier_id, invoice_number, purchase_date, status, total_amount, notes, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          b.supplierId || null,
          b.invoiceNumber || null,
          b.purchaseDate,
          b.status,
          total,
          b.notes || null,
          req.user.id,
        ]
      );
      const purchaseId = result.insertId;

      for (const line of b.items) {
        const [[item]] = await connection.query('SELECT id FROM stock_items WHERE id = ?', [line.itemId]);
        if (!item) throw new HttpError(404, `Stock item ${line.itemId} not found.`);
        await connection.query(
          `INSERT INTO purchase_items (purchase_id, item_id, quantity, unit_cost, line_total, expiry_date)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            purchaseId,
            line.itemId,
            line.quantity,
            line.unitCost,
            Number(line.quantity) * Number(line.unitCost),
            line.expiryDate || null,
          ]
        );
      }

      if (b.status === 'received') {
        await applyPurchaseStock(connection, purchaseId, req.user.id);
      }

      await recordAudit(
        {
          actorId: req.user.id,
          action: 'PURCHASE_CREATED',
          entity: 'purchase',
          entityId: purchaseId,
          details: { invoice: b.invoiceNumber || null, total, lines: b.items.length, status: b.status },
          ip: req.ip,
        },
        connection
      );
      await connection.commit();
      res.status(201).json({ success: true, data: { id: purchaseId, message: 'Purchase recorded.' } });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  })
);

router.patch(
  '/purchases/:id/status',
  manage,
  validate({ params: idParamSchema, body: purchaseStatusSchema }),
  asyncHandler(async (req, res) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [[purchase]] = await connection.query(
        'SELECT * FROM purchases WHERE id = ? FOR UPDATE',
        [req.params.id]
      );
      if (!purchase) throw new HttpError(404, 'Purchase not found.');
      if (purchase.status === 'received' && req.body.status !== 'received') {
        throw new HttpError(409, 'A received purchase cannot be changed. Record a stock adjustment instead.');
      }

      await connection.query('UPDATE purchases SET status = ? WHERE id = ?', [
        req.body.status,
        req.params.id,
      ]);

      if (req.body.status === 'received') {
        await applyPurchaseStock(connection, Number(req.params.id), req.user.id);
      }

      await recordAudit(
        {
          actorId: req.user.id,
          action: 'PURCHASE_STATUS_CHANGED',
          entity: 'purchase',
          entityId: req.params.id,
          details: { status: req.body.status },
          ip: req.ip,
        },
        connection
      );
      await connection.commit();
      res.json({ success: true, data: { message: `Purchase marked ${req.body.status}.` } });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  })
);

router.delete(
  '/purchases/:id',
  manage,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const [[purchase]] = await pool.query('SELECT * FROM purchases WHERE id = ?', [req.params.id]);
    if (!purchase) throw new HttpError(404, 'Purchase not found.');
    if (purchase.status === 'received') {
      throw new HttpError(409, 'A received purchase cannot be deleted. Record a stock adjustment instead.');
    }
    await pool.query('DELETE FROM purchases WHERE id = ?', [req.params.id]);
    res.json({ success: true, data: { message: 'Purchase deleted.' } });
  })
);

// ---------------------------------------------------------------------------
// Consumption rules (auto stock updates per meal)
// ---------------------------------------------------------------------------
router.get(
  '/consumption-rules',
  view,
  asyncHandler(async (req, res) => {
    const [rows] = await pool.query(
      `SELECT r.id, r.meal_type, r.quantity, r.active, r.item_id,
              i.name AS item_name, i.unit, i.quantity AS stock_quantity
       FROM consumption_rules r
       JOIN stock_items i ON i.id = r.item_id
       ORDER BY r.meal_type ASC, i.name ASC`
    );
    res.json({ success: true, data: rows });
  })
);

router.post(
  '/consumption-rules',
  manage,
  validate({ body: consumptionRuleSchema }),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const [result] = await pool.query(
      `INSERT INTO consumption_rules (meal_type, item_id, quantity, active) VALUES (?, ?, ?, ?)`,
      [b.mealType, b.itemId, b.quantity, b.active === false ? 0 : 1]
    );
    await recordAudit({
      actorId: req.user.id,
      action: 'CONSUMPTION_RULE_CREATED',
      entity: 'consumption_rule',
      entityId: result.insertId,
      details: b,
      ip: req.ip,
    });
    res.status(201).json({ success: true, data: { id: result.insertId, message: 'Consumption rule created.' } });
  })
);

router.patch(
  '/consumption-rules/:id',
  manage,
  validate({ params: idParamSchema, body: consumptionRuleUpdateSchema }),
  asyncHandler(async (req, res) => {
    const [[existing]] = await pool.query('SELECT * FROM consumption_rules WHERE id = ?', [req.params.id]);
    if (!existing) throw new HttpError(404, 'Consumption rule not found.');
    const b = req.body;
    await pool.query(
      'UPDATE consumption_rules SET meal_type = ?, item_id = ?, quantity = ?, active = ? WHERE id = ?',
      [
        b.mealType ?? existing.meal_type,
        b.itemId ?? existing.item_id,
        b.quantity ?? existing.quantity,
        b.active === undefined ? existing.active : b.active ? 1 : 0,
        req.params.id,
      ]
    );
    res.json({ success: true, data: { message: 'Consumption rule updated.' } });
  })
);

router.delete(
  '/consumption-rules/:id',
  manage,
  validate({ params: idParamSchema }),
  asyncHandler(async (req, res) => {
    const [result] = await pool.query('DELETE FROM consumption_rules WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) throw new HttpError(404, 'Consumption rule not found.');
    res.json({ success: true, data: { message: 'Consumption rule deleted.' } });
  })
);

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------
router.get(
  '/reports',
  view,
  validate({ query: stockReportQuerySchema }),
  asyncHandler(async (req, res) => {
    const today = todayKigali();
    const to = req.validatedQuery.to || today;
    const from = req.validatedQuery.from || addDays(to, -29);
    if (from > to) throw new HttpError(400, 'The start date must be before the end date.');

    const categoryFilter = req.validatedQuery.categoryId
      ? 'AND i.category_id = ?'
      : '';
    const categoryParam = req.validatedQuery.categoryId ? [req.validatedQuery.categoryId] : [];

    const [
      valuation,
      movementSummary,
      consumptionByItem,
      wasteByItem,
      purchasesBySupplier,
      purchasesSummary,
      mealsServed,
      purchaseTrend,
    ] = await Promise.all([
      q(
        `SELECT COALESCE(c.name, 'Uncategorised') AS name, COUNT(i.id) AS items,
                COALESCE(SUM(i.quantity), 0) AS quantity,
                COALESCE(SUM(i.quantity * i.unit_cost), 0) AS value
         FROM stock_items i
         LEFT JOIN stock_categories c ON c.id = i.category_id
         WHERE i.active = 1 ${categoryFilter}
         GROUP BY c.id, c.name ORDER BY value DESC`,
        categoryParam
      ),
      q(
        `SELECT movement_type, COUNT(*) AS count, COALESCE(SUM(quantity), 0) AS quantity,
                COALESCE(SUM(quantity * COALESCE(unit_cost, 0)), 0) AS value
         FROM stock_movements
         WHERE DATE(created_at) BETWEEN ? AND ?
         GROUP BY movement_type`,
        [from, to]
      ),
      q(
        `SELECT i.name, i.unit, COALESCE(SUM(m.quantity), 0) AS quantity,
                COALESCE(SUM(m.quantity * COALESCE(m.unit_cost, i.unit_cost)), 0) AS value
         FROM stock_movements m JOIN stock_items i ON i.id = m.item_id
         WHERE m.movement_type = 'consumption' AND DATE(m.created_at) BETWEEN ? AND ?
         GROUP BY i.id, i.name, i.unit ORDER BY quantity DESC LIMIT 10`,
        [from, to]
      ),
      q(
        `SELECT i.name, i.unit, COALESCE(SUM(m.quantity), 0) AS quantity,
                COALESCE(SUM(m.quantity * i.unit_cost), 0) AS value
         FROM stock_movements m JOIN stock_items i ON i.id = m.item_id
         WHERE m.movement_type = 'waste' AND DATE(m.created_at) BETWEEN ? AND ?
         GROUP BY i.id, i.name, i.unit ORDER BY value DESC LIMIT 10`,
        [from, to]
      ),
      q(
        `SELECT COALESCE(s.name, 'Unassigned') AS name, COUNT(p.id) AS purchases,
                COALESCE(SUM(p.total_amount), 0) AS total
         FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id
         WHERE p.status = 'received' AND p.purchase_date BETWEEN ? AND ?
         GROUP BY s.id, s.name ORDER BY total DESC LIMIT 10`,
        [from, to]
      ),
      q(
        `SELECT COUNT(*) AS count, COALESCE(SUM(total_amount), 0) AS total
         FROM purchases WHERE status = 'received' AND purchase_date BETWEEN ? AND ?`,
        [from, to]
      ),
      q(
        `SELECT meal_type, COUNT(*) AS count FROM meal_records
         WHERE meal_date BETWEEN ? AND ? GROUP BY meal_type`,
        [from, to]
      ),
      q(
        `SELECT DATE(purchase_date) AS day, COALESCE(SUM(total_amount), 0) AS total
         FROM purchases WHERE status = 'received' AND purchase_date BETWEEN ? AND ?
         GROUP BY DATE(purchase_date) ORDER BY day ASC`,
        [from, to]
      ),
    ]);

    const consumptionTotal = consumptionByItem.reduce((sum, row) => sum + Number(row.value), 0);
    const wasteTotal = wasteByItem.reduce((sum, row) => sum + Number(row.value), 0);
    const lunch = mealsServed.find((row) => row.meal_type === 'lunch')?.count || 0;
    const dinner = mealsServed.find((row) => row.meal_type === 'dinner')?.count || 0;

    res.json({
      success: true,
      data: {
        range: { from, to },
        valuation: valuation.map((row) => ({
          name: row.name,
          items: Number(row.items),
          quantity: Number(row.quantity),
          value: Number(row.value),
        })),
        valuationTotal: valuation.reduce((sum, row) => sum + Number(row.value), 0),
        movementSummary: movementSummary.map((row) => ({
          type: row.movement_type,
          count: Number(row.count),
          quantity: Number(row.quantity),
          value: Number(row.value),
        })),
        consumption: {
          items: consumptionByItem.map((row) => ({
            name: row.name,
            unit: row.unit,
            quantity: Number(row.quantity),
            value: Number(row.value),
          })),
          totalValue: consumptionTotal,
        },
        waste: {
          items: wasteByItem.map((row) => ({
            name: row.name,
            unit: row.unit,
            quantity: Number(row.quantity),
            value: Number(row.value),
          })),
          totalValue: wasteTotal,
        },
        purchases: {
          count: Number(purchasesSummary[0].count),
          total: Number(purchasesSummary[0].total),
          bySupplier: purchasesBySupplier.map((row) => ({
            name: row.name,
            purchases: Number(row.purchases),
            total: Number(row.total),
          })),
          trend: purchaseTrend.map((row) => ({ date: row.day, total: Number(row.total) })),
        },
        meals: {
          lunch: Number(lunch),
          dinner: Number(dinner),
          total: Number(lunch) + Number(dinner),
        },
      },
    });
  })
);

router.get(
  '/reports/export',
  view,
  validate({ query: exportQuerySchema }),
  asyncHandler(async (req, res) => {
    const { type } = req.validatedQuery;
    const today = todayKigali();
    const to = req.validatedQuery.to || today;
    const from = req.validatedQuery.from || addDays(to, -29);
    let header = [];
    let rows = [];

    if (type === 'inventory') {
      const [items] = await pool.query(
        `SELECT i.sku, i.name, COALESCE(c.name, '') AS category, i.unit, i.quantity,
                i.reorder_level, i.unit_cost, (i.quantity * i.unit_cost) AS value,
                COALESCE(i.expiry_date, '') AS expiry, COALESCE(i.location, '') AS location
         FROM stock_items i LEFT JOIN stock_categories c ON c.id = i.category_id
         ORDER BY i.name ASC`
      );
      header = ['SKU', 'Item', 'Category', 'Unit', 'Quantity', 'Reorder level', 'Unit cost', 'Value', 'Expiry', 'Location'];
      rows = items.map((r) => [r.sku, r.name, r.category, r.unit, r.quantity, r.reorder_level, r.unit_cost, r.value, r.expiry, r.location]);
    } else if (type === 'movements') {
      const [items] = await pool.query(
        `SELECT m.created_at, i.name AS item_name, m.movement_type, m.quantity, i.unit,
                m.balance_after, COALESCE(m.reference, '') AS reference, COALESCE(u.full_name, '') AS user_name
         FROM stock_movements m JOIN stock_items i ON i.id = m.item_id
         LEFT JOIN users u ON u.id = m.user_id
         WHERE DATE(m.created_at) BETWEEN ? AND ? ORDER BY m.created_at DESC`,
        [from, to]
      );
      header = ['Date', 'Item', 'Type', 'Quantity', 'Unit', 'Balance after', 'Reference', 'Recorded by'];
      rows = items.map((r) => [r.created_at, r.item_name, r.movement_type, r.quantity, r.unit, r.balance_after, r.reference, r.user_name]);
    } else if (type === 'purchases') {
      const [items] = await pool.query(
        `SELECT p.purchase_date, COALESCE(p.invoice_number, '') AS invoice, COALESCE(s.name, '') AS supplier,
                p.status, p.total_amount, COALESCE(p.notes, '') AS notes
         FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id
         WHERE p.purchase_date BETWEEN ? AND ? ORDER BY p.purchase_date DESC`,
        [from, to]
      );
      header = ['Date', 'Invoice', 'Supplier', 'Status', 'Total', 'Notes'];
      rows = items.map((r) => [r.purchase_date, r.invoice, r.supplier, r.status, r.total_amount, r.notes]);
    } else {
      const [items] = await pool.query(
        `SELECT DATE(m.created_at) AS day, i.name AS item_name, i.unit,
                COALESCE(SUM(m.quantity), 0) AS quantity
         FROM stock_movements m JOIN stock_items i ON i.id = m.item_id
         WHERE m.movement_type = 'consumption' AND DATE(m.created_at) BETWEEN ? AND ?
         GROUP BY day, i.id, i.name, i.unit ORDER BY day DESC`,
        [from, to]
      );
      header = ['Date', 'Item', 'Unit', 'Quantity consumed'];
      rows = items.map((r) => [r.day, r.item_name, r.unit, r.quantity]);
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="stock-${type}-${today}.csv"`);
    res.send(toCsv(header, rows));
  })
);

module.exports = router;
