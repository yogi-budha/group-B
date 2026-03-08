const express = require('express');
const router = express.Router();
const { submitExam, getMyResults, getExamResults, getAllResults, getResultById } = require('../controllers/resultController');
const { auth, authorize } = require('../middleware/auth');

router.use(auth);
router.post('/submit', authorize('student'), submitExam);
router.get('/mine', authorize('student'), getMyResults);
router.get('/exam/:examId', authorize('teacher', 'admin'), getExamResults);
router.get('/', authorize('admin'), getAllResults);
router.get('/:id', getResultById);

module.exports = router;
