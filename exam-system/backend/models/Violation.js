const mongoose = require('mongoose');

const violationSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  examId: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam', required: true },
  type: {
    type: String,
    enum: ['camera_blocked', 'no_face', 'multiple_face', 'tab_switch', 'fullscreen_exit', 'movement_detected', 'object_detected'],
    required: true
  },
  severity: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
  timestamp: { type: Date, default: Date.now },
  details: { type: String },
  snapshot: { type: String } // base64 snapshot (optional)
});

module.exports = mongoose.model('Violation', violationSchema);
