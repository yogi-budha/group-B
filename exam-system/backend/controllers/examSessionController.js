const ExamSession = require('../models/ExamSession');

exports.createExamSession = async (req, res) => {
  try {
    const { studentId, examId, resultId, startTime, ipAddress, userAgent, deviceId } = req.body;
    const session = await ExamSession.create({
      studentId,
      examId,
      resultId,
      startTime: startTime || new Date(),
      ipAddress,
      userAgent,
      deviceId,
      sessionStatus: 'active',
      frontCameraActive: true,
    });
    res.status(201).json(session);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

exports.getSessionById = async (req, res) => {
  try {
    const session = await ExamSession.findById(req.params.id)
      .populate('studentId', 'name email')
      .populate('examId', 'title duration')
      .populate('resultId');
    if (!session) return res.status(404).json({ message: 'Exam session not found' });
    res.json(session);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getSessionsByStudent = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { limit = 50, skip = 0, status } = req.query;
    const filter = { studentId };
    if (status) filter.sessionStatus = status;

    const sessions = await ExamSession.find(filter)
      .populate('examId', 'title')
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ startTime: -1 });

    const total = await ExamSession.countDocuments(filter);
    res.json({ sessions, total, limit: parseInt(limit), skip: parseInt(skip) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getSessionsByExam = async (req, res) => {
  try {
    const { examId } = req.params;
    const { limit = 50, skip = 0, status, requiresReview } = req.query;
    const filter = { examId };
    if (status) filter.sessionStatus = status;
    if (requiresReview === 'true') filter.requiresReview = true;

    const sessions = await ExamSession.find(filter)
      .populate('studentId', 'name email')
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ startTime: -1 });

    const total = await ExamSession.countDocuments(filter);
    res.json({ sessions, total, limit: parseInt(limit), skip: parseInt(skip) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updateSessionStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { sessionStatus, endTime } = req.body;

    const update = { sessionStatus };
    if (endTime) {
      update.endTime = endTime;
      const session = await ExamSession.findById(id);
      if (session && session.startTime) {
        update.actualDuration = Math.floor((new Date(endTime) - new Date(session.startTime)) / 1000);
      }
    }

    const session = await ExamSession.findByIdAndUpdate(id, update, { new: true });
    res.json(session);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updateSessionViolationCount = async (req, res) => {
  try {
    const { id } = req.params;
    const { totalEvents, suspiciousEventCount, violationCount, warningCount, highSeverityViolations, anomalyScore } = req.body;

    const session = await ExamSession.findByIdAndUpdate(
      id,
      {
        ...(totalEvents !== undefined && { totalEvents }),
        ...(suspiciousEventCount !== undefined && { suspiciousEventCount }),
        ...(violationCount !== undefined && { violationCount }),
        ...(warningCount !== undefined && { warningCount }),
        ...(highSeverityViolations !== undefined && { highSeverityViolations }),
        ...(anomalyScore !== undefined && { anomalyScore }),
        updatedAt: new Date(),
      },
      { new: true }
    );

    res.json(session);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.flagSessionForReview = async (req, res) => {
  try {
    const { id } = req.params;
    const { reviewNotes } = req.body;

    const session = await ExamSession.findByIdAndUpdate(
      id,
      {
        requiresReview: true,
        reviewNotes,
        updatedAt: new Date(),
      },
      { new: true }
    );

    res.json(session);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.submitSessionReview = async (req, res) => {
  try {
    const { id } = req.params;
    const { reviewNotes, status } = req.body;

    const session = await ExamSession.findByIdAndUpdate(
      id,
      {
        reviewedBy: req.user._id,
        reviewedAt: new Date(),
        reviewNotes,
        ...(status && { sessionStatus: status }),
        updatedAt: new Date(),
      },
      { new: true }
    ).populate('reviewedBy', 'name email');

    res.json(session);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getSessionStats = async (req, res) => {
  try {
    const { examId } = req.query;
    const filter = {};
    if (examId) filter.examId = examId;

    const [totalSessions, completedSessions, flaggedSessions, avgAnomalyScore, avgViolations] = await Promise.all([
      ExamSession.countDocuments(filter),
      ExamSession.countDocuments({ ...filter, sessionStatus: { $in: ['completed', 'submitted'] } }),
      ExamSession.countDocuments({ ...filter, requiresReview: true }),
      ExamSession.aggregate([
        { $match: filter },
        { $group: { _id: null, avgScore: { $avg: '$anomalyScore' } } },
      ]),
      ExamSession.aggregate([
        { $match: filter },
        { $group: { _id: null, avgViolations: { $avg: '$violationCount' } } },
      ]),
    ]);

    res.json({
      totalSessions,
      completedSessions,
      flaggedSessions,
      completionRate: totalSessions > 0 ? ((completedSessions / totalSessions) * 100).toFixed(2) : 0,
      reviewRate: totalSessions > 0 ? ((flaggedSessions / totalSessions) * 100).toFixed(2) : 0,
      avgAnomalyScore: avgAnomalyScore[0]?.avgScore || 0,
      avgViolationsPerSession: avgViolations[0]?.avgViolations || 0,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getPendingReviews = async (req, res) => {
  try {
    const { limit = 50, skip = 0 } = req.query;
    const sessions = await ExamSession.find({ requiresReview: true, reviewedAt: null })
      .populate('studentId', 'name email')
      .populate('examId', 'title')
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ updatedAt: -1 });

    const total = await ExamSession.countDocuments({ requiresReview: true, reviewedAt: null });
    res.json({ sessions, total, limit: parseInt(limit), skip: parseInt(skip) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteSession = async (req, res) => {
  try {
    await ExamSession.findByIdAndDelete(req.params.id);
    res.json({ message: 'Exam session deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
