const mongoose = require('mongoose');

const examSessionSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  examId: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam', required: true },
  resultId: { type: mongoose.Schema.Types.ObjectId, ref: 'Result' },
  sessionStatus: { type: String, enum: ['pending', 'active', 'paused', 'resumed', 'completed', 'submitted', 'flagged'], default: 'pending' },
  startTime: { type: Date, required: true },
  endTime: { type: Date },
  actualDuration: { type: Number }, // seconds
  plannedDuration: { type: Number }, // seconds (from exam)
  ipAddress: { type: String },
  userAgent: { type: String },
  deviceId: { type: String },
  frontCameraActive: { type: Boolean, default: true },
  sideCameraActive: { type: Boolean, default: false },
  fullscreenMode: { type: Boolean, default: true },
  tabSwitchCount: { type: Number, default: 0 },
  windowMinimizeCount: { type: Number, default: 0 },
  totalEvents: { type: Number, default: 0 },
  suspiciousEventCount: { type: Number, default: 0 },
  violationCount: { type: Number, default: 0 },
  warningCount: { type: Number, default: 0 },
  highSeverityViolations: { type: Number, default: 0 },
  autoSubmitted: { type: Boolean, default: false },
  submissionReason: { type: String }, // 'time_limit', 'max_violations', 'manual', 'system_error'
  anomalyScore: { type: Number, default: 0 }, // 0-100, higher = more suspicious
  requiresReview: { type: Boolean, default: false },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewedAt: { type: Date },
  reviewNotes: { type: String },
  sessionHash: { type: String }, // for session integrity
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

examSessionSchema.index({ studentId: 1, examId: 1, startTime: -1 });
examSessionSchema.index({ sessionStatus: 1, requiresReview: 1 });
examSessionSchema.index({ startTime: -1 });

module.exports = mongoose.model('ExamSession', examSessionSchema);
