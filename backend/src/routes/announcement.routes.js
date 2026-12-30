const express = require('express');
const { pool } = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.get(
  '/',
  authenticate,
  asyncHandler(async (req, res) => {
    const audience =
      req.user.role === 'student'
        ? ['all', 'students']
        : req.user.role === 'staff'
          ? ['all', 'staff']
          : ['all', 'students', 'staff'];

    const placeholders = audience.map(() => '?').join(', ');
    const [rows] = await pool.query(
      `SELECT id, title, body, audience, created_at
       FROM announcements
       WHERE active = 1 AND audience IN (${placeholders})
       ORDER BY created_at DESC
       LIMIT 30`,
      audience
    );

    res.json({ success: true, data: rows });
  })
);

module.exports = router;
