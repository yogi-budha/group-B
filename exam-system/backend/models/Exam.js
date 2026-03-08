const mongoose = require('mongoose');

const examSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  teacherId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  duration: { type: Number, required: true }, // in minutes
  startTime: { type: Date, required: true },
  endTime: { type: Date, required: true },
  totalMarks: { type: Number, default: 0 },
  passingMarks: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
  allowedStudents: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], // empty = all students
  maxViolations: { type: Number, default: 3 },
  createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Exam', examSchema);
