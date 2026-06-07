const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate, authorize('admin'));

router.get('/lecturers', adminController.getLecturers);
router.post('/lecturers', adminController.createLecturer);
router.put('/lecturers/:id', adminController.updateLecturer);
router.patch('/lecturers/:id/toggle-active', adminController.toggleLecturerActive);
router.post('/lecturers/:id/reset-password', adminController.resetLecturerPassword);

module.exports = router;
