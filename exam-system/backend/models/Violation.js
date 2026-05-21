const mongoose = require('mongoose');

const violationSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  examId: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam', required: true },
  type: {
    type: String,
    enum: ['camera_blocked', 'no_face', 'multiple_face', 'tab_switch', 'fullscreen_exit', 'movement_detected', 'object_detected', 'head_movement', 'gaze_away', 'multiple_person_side', 'phone_detected', 'suspicious_object', 'leaving_seat', 'side_activity'],
    required: true
  },
  eventType: { type: String },
  confidence: { type: Number, min: 0, max: 1 },
  severity: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
  timestamp: { type: Date, default: Date.now },
  details: { type: String },
  snapshot: { type: String }, // base64 snapshot (optional)
  evidenceImagePath: { type: String },
  evidenceVideoPath: { type: String },
  evidenceTimestamp: { type: Date },
  source: { type: String, enum: ['front', 'side', 'unknown'], default: 'unknown' }
});

module.exports = mongoose.model('Violation', violationSchema);
