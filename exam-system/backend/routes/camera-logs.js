const express = require('express');
const router = express.Router();
const { auth, authorize } = require('../middleware/auth');
const {
  logCameraActivity,
  getCameraLogsBySession,
  getCameraLogsByExam,
  getCameraLogsByStudent,
  getCameraLogById,
  getCameraQualityStats,
  getErrorLogs,
  updateCameraLog,
  deleteCameraLog,
} = require('../controllers/cameraLogController');

router.use(auth);

router.post('/', logCameraActivity);
router.get('/session/:examSessionId', getCameraLogsBySession);
router.get('/exam/:examId', getCameraLogsByExam);
router.get('/student/:studentId', getCameraLogsByStudent);
router.get('/errors/all', getErrorLogs);
router.get('/stats/quality', getCameraQualityStats);
router.get('/:id', getCameraLogById);
router.put('/:id', updateCameraLog);
router.delete('/:id', authorize('admin'), deleteCameraLog);

module.exports = router;
