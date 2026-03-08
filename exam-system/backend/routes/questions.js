const express = require('express');
const router = express.Router();
const { addQuestion, addBulkQuestions, updateQuestion, deleteQuestion } = require('../controllers/questionController');
const { auth, authorize } = require('../middleware/auth');

router.use(auth);
router.post('/', authorize('teacher', 'admin'), addQuestion);
router.post('/bulk', authorize('teacher', 'admin'), addBulkQuestions);
router.put('/:id', authorize('teacher', 'admin'), updateQuestion);
router.delete('/:id', authorize('teacher', 'admin'), deleteQuestion);

module.exports = router;
