const Warning = require('../models/Warning');

exports.createWarning = async (req, res) => {
  try {
    const { studentId, examId, eventId, violationId, warningType, message, severity, reason, actionTaken } = req.body;
    const warning = await Warning.create({
      studentId,
      examId,
      eventId,
      violationId,
      warningType,
      message,
      severity: severity || 'medium',
      reason,
      actionTaken,
    });

    // Emit real-time warning via Socket.IO
    req.io?.to(`exam-${examId}`).emit('new-warning', {
      ...warning.toObject(),
      studentName: req.user?.name || 'Unknown',
    });

    res.status(201).json(warning);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

exports.getWarningsByStudent = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { examId, limit = 50, skip = 0 } = req.query;
    const filter = { studentId };
    if (examId) filter.examId = examId;

    const warnings = await Warning.find(filter)
      .populate('violationId')
      .populate('eventId')
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ issuedAt: -1 });

    const total = await Warning.countDocuments(filter);
    res.json({ warnings, total, limit: parseInt(limit), skip: parseInt(skip) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getWarningsByExam = async (req, res) => {
  try {
    const { examId } = req.params;
    const { limit = 50, skip = 0, severity } = req.query;
    const filter = { examId };
    if (severity) filter.severity = severity;

    const warnings = await Warning.find(filter)
      .populate('studentId', 'name email')
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ issuedAt: -1 });

    const total = await Warning.countDocuments(filter);
    res.json({ warnings, total, limit: parseInt(limit), skip: parseInt(skip) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getWarningById = async (req, res) => {
  try {
    const warning = await Warning.findById(req.params.id)
      .populate('studentId')
      .populate('examId')
      .populate('violationId')
      .populate('eventId');
    if (!warning) return res.status(404).json({ message: 'Warning not found' });
    res.json(warning);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.acknowledgeWarning = async (req, res) => {
  try {
    const { id } = req.params;
    const { acknowledgedBy } = req.body;

    const warning = await Warning.findByIdAndUpdate(
      id,
      {
        acknowledgedAt: new Date(),
        acknowledgedBy: acknowledgedBy || 'system',
      },
      { new: true }
    );

    res.json(warning);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updateWarningOutcome = async (req, res) => {
  try {
    const { id } = req.params;
    const { isEffective, followUpAction } = req.body;

    const warning = await Warning.findByIdAndUpdate(
      id,
      {
        isEffective,
        followUpAction,
      },
      { new: true }
    );

    res.json(warning);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getWarningStats = async (req, res) => {
  try {
    const { examId, studentId } = req.query;
    const filter = {};
    if (examId) filter.examId = examId;
    if (studentId) filter.studentId = studentId;

    const [totalWarnings, acknowledgedWarnings, effectiveWarnings] = await Promise.all([
      Warning.countDocuments(filter),
      Warning.countDocuments({ ...filter, acknowledgedAt: { $ne: null } }),
      Warning.countDocuments({ ...filter, isEffective: true }),
    ]);

    const bySeverity = await Warning.aggregate([
      { $match: filter },
      { $group: { _id: '$severity', count: { $sum: 1 } } },
    ]);

    const byType = await Warning.aggregate([
      { $match: filter },
      { $group: { _id: '$warningType', count: { $sum: 1 } } },
    ]);

    res.json({
      totalWarnings,
      acknowledgedWarnings,
      effectiveWarnings,
      acknowledgementRate: totalWarnings > 0 ? ((acknowledgedWarnings / totalWarnings) * 100).toFixed(2) : 0,
      effectiveness: totalWarnings > 0 ? ((effectiveWarnings / totalWarnings) * 100).toFixed(2) : 0,
      bySeverity,
      byType,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteWarning = async (req, res) => {
  try {
    await Warning.findByIdAndDelete(req.params.id);
    res.json({ message: 'Warning deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
