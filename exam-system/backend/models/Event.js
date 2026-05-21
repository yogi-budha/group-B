const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  examId: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam', required: true },
  examSessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'ExamSession' },
  eventType: { type: String, required: true, trim: true }, // e.g., 'mobile_detected', 'gaze_away', 'tab_switch'
  category: { type: String, enum: ['detection', 'behavior', 'system', 'proctoring'], default: 'detection' },
  cameraSource: { type: String, enum: ['front', 'side', 'both', 'unknown'], default: 'front' },
  confidence: { type: Number, min: 0, max: 1 },
  severity: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
  isSuspicious: { type: Boolean, default: false },
  details: { type: String },
  metadata: {
    brightness: Number,
    faceDetected: Boolean,
    faceCount: Number,
    detectedObjects: [String],
    gazeDuration: Number,
    movementIntensity: Number,
  },
  timestamp: { type: Date, default: Date.now },
  processedAt: { type: Date },
  createdAt: { type: Date, default: Date.now }
});

eventSchema.index({ studentId: 1, examId: 1, timestamp: -1 });
eventSchema.index({ isSuspicious: 1, examId: 1 });

module.exports = mongoose.model('Event', eventSchema);
