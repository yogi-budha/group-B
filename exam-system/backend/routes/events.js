const express = require('express');
const router = express.Router();
const { auth, authorize } = require('../middleware/auth');
const {
  logEvent,
  getEventsByExam,
  getEventsByStudent,
  getSuspiciousEvents,
  getEventById,
  updateEvent,
  getEventStats,
  deleteEvent,
} = require('../controllers/eventController');

router.use(auth);

router.post('/', logEvent);
router.get('/exam/:examId', getEventsByExam);
router.get('/student/:studentId', getEventsByStudent);
router.get('/suspicious/all', getSuspiciousEvents);
router.get('/stats/all', getEventStats);
router.get('/:id', getEventById);
router.put('/:id', authorize('admin', 'teacher'), updateEvent);
router.delete('/:id', authorize('admin'), deleteEvent);

module.exports = router;
