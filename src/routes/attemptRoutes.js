const express = require('express');
const router = express.Router();
const attemptController = require('../controllers/attemptController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate, authorize('student'));

router.post('/start/:testId', attemptController.startTest);
router.get('/result/:testId', attemptController.getResult);
router.post('/:id/screenshot', attemptController.reportScreenshot);
router.get('/:id', attemptController.getAttempt);
router.put('/:id/answers', attemptController.saveAnswers);
router.post('/:id/submit', attemptController.submitTest);

module.exports = router;
