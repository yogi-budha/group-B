const mongoose = require('mongoose');

const warningSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  examId: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam', required: true },
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event' },
  violationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Violation' },
  warningType: { type: String, enum: ['verbal', 'visual', 'audio', 'system_alert'], required: true },
  message: { type: String, required: true },
  severity: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
  reason: { type: String }, // The event/violation reason for the warning
  issuedAt: { type: Date, default: Date.now },
  acknowledgedAt: { type: Date },
  acknowledgedBy: { type: String }, // student's response or system confirmation
  actionTaken: { type: String }, // e.g., 'exam_paused', 'recording_enabled', 'admin_notified'
  followUpAction: { type: String },
  isEffective: { type: Boolean }, // did the warning stop the behavior?
  createdAt: { type: Date, default: Date.now }
});

warningSchema.index({ studentId: 1, examId: 1, issuedAt: -1 });
warningSchema.index({ violationId: 1 });

module.exports = mongoose.model('Warning', warningSchema);
