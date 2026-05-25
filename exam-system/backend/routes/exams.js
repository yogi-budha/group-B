const express = require('express');
const router = express.Router();
const { createExam, getExams, getExamById, updateExam, deleteExam, getExamWithQuestions, getExamDashboard } = require('../controllers/examController');
const { auth, authorize } = require('../middleware/auth');
const studentTracker = require('../socket/activeStudentTracker');

router.use(auth);
router.get('/', getExams);
router.post('/', authorize('teacher', 'admin'), createExam);
router.get('/:id', getExamById);
router.get('/:id/questions', getExamWithQuestions);
router.get('/:id/dashboard', authorize('teacher', 'admin'), getExamDashboard);
router.get('/:id/active-students', authorize('teacher', 'admin'), (req, res) => {
  try {
    const { id: examId } = req.params;
    
    if (!examId) {
      return res.status(400).json({ error: 'Missing examId parameter' });
    }

    const activeStudents = studentTracker.getActiveStudents(examId);
    const count = studentTracker.getActiveStudentCount(examId);

    return res.json({
      examId,
      count,
      students: activeStudents,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[API] Error fetching active students:', error);
    return res.status(500).json({ error: 'Failed to fetch active students' });
  }
});
router.put('/:id', authorize('teacher', 'admin'), updateExam);
router.delete('/:id', authorize('teacher', 'admin'), deleteExam);

module.exports = router;
