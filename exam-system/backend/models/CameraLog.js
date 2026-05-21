const mongoose = require('mongoose');

const cameraLogSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  examId: { type: mongoose.Schema.Types.ObjectId, ref: 'Exam', required: true },
  examSessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'ExamSession' },
  cameraSource: { type: String, enum: ['front', 'side', 'both'], required: true },
  logType: { type: String, enum: ['frame_capture', 'status_change', 'error', 'initialization'], required: true },
  status: { type: String, enum: ['active', 'inactive', 'blocked', 'error', 'recovering'], default: 'active' },
  frameCount: { type: Number, default: 0 },
  droppedFrames: { type: Number, default: 0 },
  averageFps: { type: Number },
  brightness: { type: Number }, // 0-255
  quality: { type: String, enum: ['excellent', 'good', 'fair', 'poor'], default: 'good' },
  issuedAt: { type: Date, default: Date.now },
  details: { type: String },
  errorMessage: { type: String },
  resolution: {
    width: Number,
    height: Number,
  },
  duration: { type: Number }, // milliseconds
  createdAt: { type: Date, default: Date.now }
});

cameraLogSchema.index({ studentId: 1, examId: 1, issuedAt: -1 });
cameraLogSchema.index({ examSessionId: 1, cameraSource: 1 });

module.exports = mongoose.model('CameraLog', cameraLogSchema);
