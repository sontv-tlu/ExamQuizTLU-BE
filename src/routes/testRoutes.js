const express = require('express');
const router = express.Router();
const testController = require('../controllers/testController');
const { authenticate, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');

router.get('/my-tests', authenticate, authorize('student'), testController.getStudentTests);

router.use(authenticate, authorize('lecturer', 'admin'));

router.get('/', testController.getTests);
router.get('/:id', testController.getTestById);
router.post('/', testController.createTest);
router.put('/:id', testController.updateTest);
router.post('/:id/students', testController.addStudentsToTest);
router.delete('/:id/students', testController.removeStudentsFromTest);
router.post('/:id/questions/import', upload.single('file'), testController.importQuestions);
router.post('/:id/answers/import', upload.single('file'), testController.importAnswers);

module.exports = router;
