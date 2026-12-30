const { ZodError } = require('zod');
const config = require('../config/env');

function notFound(req, res) {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, next) {
  if (res.headersSent) return;

  if (error instanceof ZodError) {
    return res.status(422).json({
      success: false,
      message: 'Please check the highlighted fields.',
      details: error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })),
    });
  }

  if (error.code === 'ER_DUP_ENTRY') {
    let message = 'A record with these details already exists.';
    if (String(error.sqlMessage).includes('uq_users_email') || String(error.sqlMessage).includes('email')) {
      message = 'An account with this email already exists.';
    } else if (String(error.sqlMessage).includes('uq_students_number')) {
      message = 'This student number is already in use.';
    } else if (String(error.sqlMessage).includes('uq_one_meal_per_day')) {
      message = 'This meal has already been collected today.';
    } else if (String(error.sqlMessage).includes('uq_payments_reference')) {
      message = 'This payment reference has already been recorded.';
    } else if (String(error.sqlMessage).includes('uq_stock_items_sku')) {
      message = 'This stock code (SKU) is already in use.';
    } else if (String(error.sqlMessage).includes('uq_suppliers_name')) {
      message = 'A supplier with this name already exists.';
    } else if (String(error.sqlMessage).includes('uq_stock_categories_name')) {
      message = 'A category with this name already exists.';
    } else if (String(error.sqlMessage).includes('uq_consumption_rule')) {
      message = 'This item already has a consumption rule for that meal.';
    } else if (String(error.sqlMessage).includes('uq_purchases_invoice')) {
      message = 'A purchase with this invoice number already exists.';
    }
    return res.status(409).json({ success: false, message });
  }

  if (error.code === 'ER_ROW_IS_REFERENCED_2') {
    return res.status(409).json({
      success: false,
      message: 'This record is in use and cannot be deleted. Deactivate it instead.',
    });
  }

  if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
    return res.status(401).json({ success: false, message: 'Your session is invalid or expired.' });
  }

  const status = error.status || 500;
  if (status >= 500) {
    // eslint-disable-next-line no-console
    console.error('[error]', error);
  }

  const message =
    status >= 500 && config.nodeEnv === 'production'
      ? 'Something went wrong. Please try again later.'
      : error.message || 'Request failed.';

  return res.status(status).json({
    success: false,
    message,
    ...(error.details ? { details: error.details } : {}),
  });
}

module.exports = { notFound, errorHandler };
