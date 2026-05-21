const Violation = require('../models/Violation');

exports.logViolation = async (req, res) => {
  try {
    const { examId, type, details, snapshot, source, eventType, confidence } = req.body;
    const severityMap = {
      camera_blocked: 'high',
      no_face: 'medium',
      multiple_face: 'high',
      tab_switch: 'medium',
      fullscreen_exit: 'low',
      movement_detected: 'low',
      object_detected: 'high',
      head_movement: 'low',
      gaze_away: 'medium',
      multiple_person_side: 'high',
      phone_detected: 'high',
      suspicious_object: 'high',
      leaving_seat: 'high',
      side_activity: 'low'
    };
    const violation = await Violation.create({
      studentId: req.user._id,
      examId,
      type,
      eventType: eventType || type,
      confidence: typeof confidence === 'number' ? confidence : undefined,
      details,
      snapshot,
      source: source || 'unknown',
      severity: severityMap[type] || 'medium'
    });
    // Emit to socket
    req.io.to('admin-monitor').emit('new-violation', {
      ...violation.toObject(),
      studentName: req.user.name
    });
    // Count violations for this exam session
    const count = await Violation.countDocuments({ studentId: req.user._id, examId });
    res.json({ violation, totalViolations: count });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getExamViolations = async (req, res) => {
  try {
    const violations = await Violation.find({ examId: req.params.examId })
      .populate('studentId', 'name email')
      .sort({ timestamp: -1 });
    res.json(violations);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getAllViolations = async (req, res) => {
  try {
    const violations = await Violation.find()
      .populate('studentId', 'name email')
      .populate('examId', 'title')
      .sort({ timestamp: -1 })
      .limit(200);
    res.json(violations);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getStudentViolations = async (req, res) => {
  try {
    const violations = await Violation.find({ studentId: req.params.studentId })
      .populate('examId', 'title')
      .sort({ timestamp: -1 });
    res.json(violations);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
