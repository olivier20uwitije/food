const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate, authorize } = require('../middleware/auth');
const { backupCodeGenerateLimiter } = require('../middleware/rateLimits');
const { createQrToken, createBackupCode } = require('../services/meal');
const { recordAudit } = require('../services/audit');

const router = express.Router();

router.post(
  '/qr-token',
  authenticate,
  authorize('student'),
  asyncHandler(async (req, res) => {
    const data = await createQrToken(req.user);
    await recordAudit({
      actorId: req.user.id,
      action: 'QR_TOKEN_GENERATED',
      entity: 'qr_token',
      details: { expiresAt: data.expiresAt },
      ip: req.ip,
    });
    res.json({ success: true, data });
  })
);

router.post(
  '/backup-code',
  authenticate,
  authorize('student'),
  backupCodeGenerateLimiter,
  asyncHandler(async (req, res) => {
    const data = await createBackupCode(req.user);
    await recordAudit({
      actorId: req.user.id,
      action: 'BACKUP_CODE_GENERATED',
      entity: 'meal_backup_code',
      details: { expiresAt: data.expiresAt, maxAttempts: data.maxAttempts },
      ip: req.ip,
    });
    res.json({ success: true, data });
  })
);

module.exports = router;
