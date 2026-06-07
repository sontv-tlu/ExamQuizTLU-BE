const express = require('express');
const router = express.Router();
const studentController = require('../controllers/studentController');
const { authenticate, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');

router.use(authenticate, authorize('lecturer', 'admin'));

router.get('/', studentController.getStudents);
router.post('/', studentController.createStudent);
router.patch('/bulk-toggle-active', studentController.bulkToggleActive);
router.post('/import', upload.single('file'), studentController.importStudents);
router.get('/by-class/:classId', studentController.getStudentsByClass);
router.patch('/:id/toggle-active', studentController.toggleStudentActive);
router.delete('/:id', studentController.deleteStudent);

module.exports = router;
