const express = require('express');
const authRoutes = require('./auth.routes');
const studentRoutes = require('./student.routes');
const mealRoutes = require('./meal.routes');
const staffRoutes = require('./staff.routes');
const adminRoutes = require('./admin.routes');
const announcementRoutes = require('./announcement.routes');
const aiRoutes = require('./ai.routes');
const stockRoutes = require('./stock.routes');
const analyticsRoutes = require('./analytics.routes');

const router = express.Router();

router.use('/auth', authRoutes);
router.use('/students', studentRoutes);
router.use('/meals', mealRoutes);
router.use('/staff', staffRoutes);
router.use('/stock', stockRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/admin', adminRoutes);
router.use('/announcements', announcementRoutes);
router.use('/ai', aiRoutes);

module.exports = router;
