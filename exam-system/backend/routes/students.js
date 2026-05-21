const express = require('express');
const router = express.Router();
const { auth, authorize } = require('../middleware/auth');
const {
  createStudent,
  getStudentByUserId,
  getStudentById,
  getAllStudents,
  updateStudent,
  getStudentStats,
  addDeviceToStudent,
  deleteStudent,
} = require('../controllers/studentController');

router.use(auth);

router.post('/', authorize('admin'), createStudent);
router.get('/', authorize('admin', 'teacher'), getAllStudents);
router.get('/user/:userId', getStudentByUserId);
router.get('/:id', getStudentById);
router.get('/:id/stats', getStudentStats);
router.put('/:id', authorize('admin'), updateStudent);
router.post('/:id/device', addDeviceToStudent);
router.delete('/:id', authorize('admin'), deleteStudent);

module.exports = router;
