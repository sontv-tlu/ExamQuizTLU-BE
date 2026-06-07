const express = require('express');
const router = express.Router();
const scoreController = require('../controllers/scoreController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate, authorize('lecturer', 'admin'));

router.get('/filter-options', scoreController.getFilterOptions);
router.get('/attempt-detail', scoreController.getAttemptDetail);
router.get('/export', scoreController.exportScores);
router.get('/', scoreController.getScores);

module.exports = router;
