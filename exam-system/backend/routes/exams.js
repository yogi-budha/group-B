const express = require('express');
const router = express.Router();
const { createExam, getExams, getExamById, updateExam, deleteExam, getExamWithQuestions, getExamDashboard } = require('../controllers/examController');
const { auth, authorize } = require('../middleware/auth');

router.use(auth);
router.get('/', getExams);
router.post('/', authorize('teacher', 'admin'), createExam);
router.get('/:id', getExamById);
router.get('/:id/questions', getExamWithQuestions);
router.get('/:id/dashboard', authorize('teacher', 'admin'), getExamDashboard);
router.put('/:id', authorize('teacher', 'admin'), updateExam);
router.delete('/:id', authorize('teacher', 'admin'), deleteExam);

module.exports = router;
