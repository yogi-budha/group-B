const express = require('express');
const router = express.Router();
const { auth, authorize } = require('../middleware/auth');
const {
  createExamSession,
  getSessionById,
  getSessionsByStudent,
  getSessionsByExam,
  updateSession,  // ✅ NEW: General update method
  updateSessionStatus,
  updateSessionViolationCount,
  flagSessionForReview,
  submitSessionReview,
  getSessionStats,
  getPendingReviews,
  deleteSession,
} = require('../controllers/examSessionController');

router.use(auth);

router.post('/', createExamSession);
router.get('/student/:studentId', getSessionsByStudent);
router.get('/exam/:examId', getSessionsByExam);
router.get('/pending/reviews', getPendingReviews);
router.get('/stats/all', getSessionStats);
router.get('/:id', getSessionById);
// ✅ NEW: General update route for camera status and other session fields
router.put('/:id', updateSession);
router.put('/:id/status', updateSessionStatus);
router.put('/:id/violations', updateSessionViolationCount);
router.post('/:id/flag', authorize('admin', 'teacher'), flagSessionForReview);
router.post('/:id/review', authorize('admin'), submitSessionReview);
router.delete('/:id', authorize('admin'), deleteSession);

module.exports = router;
