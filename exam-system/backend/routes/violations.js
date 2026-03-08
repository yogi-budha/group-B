const express = require('express');
const router = express.Router();
const { logViolation, getExamViolations, getAllViolations, getStudentViolations } = require('../controllers/violationController');
const { auth, authorize } = require('../middleware/auth');

router.use(auth);
router.post('/', authorize('student'), logViolation);
router.get('/exam/:examId', authorize('teacher', 'admin'), getExamViolations);
router.get('/student/:studentId', authorize('admin'), getStudentViolations);
router.get('/', authorize('admin'), getAllViolations);

module.exports = router;
