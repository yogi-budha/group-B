const express = require('express');
const router = express.Router();
const { auth, authorize } = require('../middleware/auth');
const {
  createWarning,
  getWarningsByStudent,
  getWarningsByExam,
  getWarningById,
  acknowledgeWarning,
  updateWarningOutcome,
  getWarningStats,
  deleteWarning,
} = require('../controllers/warningController');

router.use(auth);

router.post('/', createWarning);
router.get('/student/:studentId', getWarningsByStudent);
router.get('/exam/:examId', getWarningsByExam);
router.get('/stats/all', getWarningStats);
router.get('/:id', getWarningById);
router.post('/:id/acknowledge', acknowledgeWarning);
router.put('/:id', updateWarningOutcome);
router.delete('/:id', authorize('admin'), deleteWarning);

module.exports = router;
