const express = require('express');
const router = express.Router();
const { auth, authorize } = require('../middleware/auth');
const {
  createEvidence,
  getEvidenceByViolation,
  getEvidenceByExam,
  getEvidenceByStudent,
  getEvidenceById,
  downloadEvidence,
  verifyEvidence,
  archiveEvidence,
  softDeleteEvidence,
  getEvidenceStats,
  deleteEvidenceFile,
} = require('../controllers/evidenceController');

router.use(auth);

router.post('/', createEvidence);
router.get('/violation/:violationId', getEvidenceByViolation);
router.get('/exam/:examId', getEvidenceByExam);
router.get('/student/:studentId', getEvidenceByStudent);
router.get('/stats/all', getEvidenceStats);
router.get('/:id', getEvidenceById);
router.get('/:id/download', downloadEvidence);
router.post('/:id/verify', authorize('admin'), verifyEvidence);
router.post('/:id/archive', authorize('admin'), archiveEvidence);
router.post('/:id/soft-delete', authorize('admin'), softDeleteEvidence);
router.delete('/:id', authorize('admin'), deleteEvidenceFile);

module.exports = router;
