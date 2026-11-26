const express = require('express');
const router = express.Router();
const settingController = require('../controllers/settingController');
const { authenticate, requireRoles } = require('../middleware/auth');

router.use(authenticate);

router.get('/', requireRoles('admin', 'SYSTEM_ADMIN', 'zone_officer', 'ZONE_EXPERT'), settingController.getSettings);
router.put('/:key', requireRoles('admin', 'SYSTEM_ADMIN'), settingController.upsertSetting);

module.exports = router;
