const express = require('express');
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const HttpError = require('../utils/httpError');
const validate = require('../middleware/validate');
const { authenticate, signToken, getUserById } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimits');
const { recordAudit } = require('../services/audit');
const { loginSchema, changePasswordSchema } = require('../validators/schemas');
const { toMysqlDateTime } = require('../utils/dates');

const router = express.Router();

router.post(
  '/login',
  authLimiter,
  validate({ body: loginSchema }),
  asyncHandler(async (req, res) => {
    const [[row]] = await pool.query(
      `SELECT id, password_hash, status FROM users WHERE email = ? LIMIT 1`,
      [req.body.email]
    );
    if (!row) throw new HttpError(401, 'Invalid email or password.');

    const valid = await bcrypt.compare(req.body.password, row.password_hash);
    if (!valid) throw new HttpError(401, 'Invalid email or password.');
    if (row.status !== 'active') {
      throw new HttpError(403, 'This account has been deactivated. Contact the administrator.');
    }

    await pool.query('UPDATE users SET last_login_at = ? WHERE id = ?', [
      toMysqlDateTime(new Date()),
      row.id,
    ]);

    const user = await getUserById(row.id);
    const token = signToken(user);

    await recordAudit({
      actorId: user.id,
      action: 'AUTH_LOGIN',
      entity: 'user',
      entityId: user.id,
      details: { role: user.role },
      ip: req.ip,
    });

    res.json({ success: true, data: { token, user } });
  })
);

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: { user: req.user } });
  })
);

router.post(
  '/change-password',
  authenticate,
  validate({ body: changePasswordSchema }),
  asyncHandler(async (req, res) => {
    const [[row]] = await pool.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    const valid = await bcrypt.compare(req.body.currentPassword, row.password_hash);
    if (!valid) throw new HttpError(400, 'Your current password is incorrect.');

    const hash = await bcrypt.hash(req.body.newPassword, 12);
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, req.user.id]);
    await recordAudit({
      actorId: req.user.id,
      action: 'PASSWORD_CHANGED',
      entity: 'user',
      entityId: req.user.id,
      ip: req.ip,
    });

    res.json({ success: true, data: { message: 'Password updated successfully.' } });
  })
);

router.post(
  '/logout',
  authenticate,
  asyncHandler(async (req, res) => {
    await recordAudit({
      actorId: req.user.id,
      action: 'AUTH_LOGOUT',
      entity: 'user',
      entityId: req.user.id,
      ip: req.ip,
    });
    res.json({ success: true, data: { message: 'Signed out.' } });
  })
);

module.exports = router;
