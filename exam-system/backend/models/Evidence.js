const mongoose = require('mongoose');

const evidenceSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  examId: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam', required: true },
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event' },
  violationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Violation' },
  evidenceType: { type: String, enum: ['screenshot', 'video_clip', 'log', 'metadata'], required: true },
  fileName: { type: String },
  filePath: { type: String, required: true },
  fileSize: { type: Number }, // in bytes
  mimeType: { type: String },
  duration: { type: Number }, // for video clips, in milliseconds
  capturedAt: { type: Date, required: true },
  cameraSource: { type: String, enum: ['front', 'side', 'both', 'unknown'], default: 'unknown' },
  eventType: { type: String },
  description: { type: String },
  hash: { type: String }, // SHA256 hash for integrity verification
  isVerified: { type: Boolean, default: false },
  metadata: {
    width: Number,
    height: Number,
    frameCount: Number,
    fps: Number,
  },
  archivedAt: { type: Date },
  deletedAt: { type: Date },
  createdAt: { type: Date, default: Date.now }
});

evidenceSchema.index({ studentId: 1, examId: 1, capturedAt: -1 });
evidenceSchema.index({ violationId: 1 });
evidenceSchema.index({ eventId: 1 });

module.exports = mongoose.model('Evidence', evidenceSchema);
