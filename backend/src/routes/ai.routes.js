const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { aiLimiter } = require('../middleware/rateLimits');
const { ask, getSuggestions } = require('../services/ai');
const { askAiSchema } = require('../validators/schemas');

const router = express.Router();

router.use(authenticate);

router.post(
  '/ask',
  aiLimiter,
  validate({ body: askAiSchema }),
  asyncHandler(async (req, res) => {
    const result = await ask({
      question: req.body.question,
      language: req.body.language,
      studentId: req.user.id,
    });
    res.json({ success: true, data: result });
  })
);

router.get(
  '/suggestions',
  asyncHandler(async (req, res) => {
    const suggestions = await getSuggestions();
    res.json({ success: true, data: suggestions });
  })
);

module.exports = router;
