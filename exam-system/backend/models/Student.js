const mongoose = require('mongoose');

const studentSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  studentId: { type: String, required: true, unique: true, trim: true },
  enrollmentDate: { type: Date, default: Date.now },
  totalExamsTaken: { type: Number, default: 0 },
  totalViolations: { type: Number, default: 0 },
  averageScore: { type: Number, default: 0 },
  riskLevel: { type: String, enum: ['low', 'medium', 'high'], default: 'low' },
  flaggedForReview: { type: Boolean, default: false },
  lastActivityAt: { type: Date },
  devices: [{
    deviceId: String,
    deviceName: String,
    ipAddress: String,
    firstSeenAt: Date,
    lastSeenAt: Date,
  }],
  suspiciousActivityCount: { type: Number, default: 0 },
  notes: { type: String },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Student', studentSchema);
