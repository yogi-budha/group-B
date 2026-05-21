const CameraLog = require('../models/CameraLog');

exports.logCameraActivity = async (req, res) => {
  try {
    const { studentId, examId, examSessionId, cameraSource, logType, status, frameCount, brightness, quality, resolution, details } = req.body;
    const cameraLog = await CameraLog.create({
      studentId,
      examId,
      examSessionId,
      cameraSource,
      logType: logType || 'frame_capture',
      status: status || 'active',
      frameCount: frameCount || 0,
      brightness,
      quality: quality || 'good',
      resolution,
      details,
      issuedAt: new Date(),
    });
    res.status(201).json(cameraLog);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

exports.getCameraLogsBySession = async (req, res) => {
  try {
    const { examSessionId } = req.params;
    const { cameraSource, limit = 100, skip = 0 } = req.query;
    const filter = { examSessionId };
    if (cameraSource) filter.cameraSource = cameraSource;

    const logs = await CameraLog.find(filter)
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ issuedAt: -1 });

    const total = await CameraLog.countDocuments(filter);
    res.json({ logs, total, limit: parseInt(limit), skip: parseInt(skip) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getCameraLogsByExam = async (req, res) => {
  try {
    const { examId } = req.params;
    const { cameraSource, logType, limit = 100, skip = 0 } = req.query;
    const filter = { examId };
    if (cameraSource) filter.cameraSource = cameraSource;
    if (logType) filter.logType = logType;

    const logs = await CameraLog.find(filter)
      .populate('studentId', 'name email')
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ issuedAt: -1 });

    const total = await CameraLog.countDocuments(filter);
    res.json({ logs, total, limit: parseInt(limit), skip: parseInt(skip) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getCameraLogsByStudent = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { examId, limit = 100, skip = 0 } = req.query;
    const filter = { studentId };
    if (examId) filter.examId = examId;

    const logs = await CameraLog.find(filter)
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ issuedAt: -1 });

    const total = await CameraLog.countDocuments(filter);
    res.json({ logs, total, limit: parseInt(limit), skip: parseInt(skip) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getCameraLogById = async (req, res) => {
  try {
    const log = await CameraLog.findById(req.params.id)
      .populate('studentId')
      .populate('examId')
      .populate('examSessionId');
    if (!log) return res.status(404).json({ message: 'Camera log not found' });
    res.json(log);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getCameraQualityStats = async (req, res) => {
  try {
    const { examId, examSessionId } = req.query;
    const filter = {};
    if (examId) filter.examId = examId;
    if (examSessionId) filter.examSessionId = examSessionId;

    const [avgBrightness, qualityDistribution, statusDistribution] = await Promise.all([
      CameraLog.aggregate([
        { $match: { ...filter, brightness: { $ne: null } } },
        { $group: { _id: null, avgBrightness: { $avg: '$brightness' } } },
      ]),
      CameraLog.aggregate([
        { $match: filter },
        { $group: { _id: '$quality', count: { $sum: 1 } } },
      ]),
      CameraLog.aggregate([
        { $match: filter },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);

    res.json({
      avgBrightness: avgBrightness[0]?.avgBrightness || 0,
      qualityDistribution,
      statusDistribution,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getErrorLogs = async (req, res) => {
  try {
    const { examId, limit = 50, skip = 0 } = req.query;
    const filter = { logType: 'error' };
    if (examId) filter.examId = examId;

    const logs = await CameraLog.find(filter)
      .populate('studentId', 'name email')
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ issuedAt: -1 });

    const total = await CameraLog.countDocuments(filter);
    res.json({ logs, total, limit: parseInt(limit), skip: parseInt(skip) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updateCameraLog = async (req, res) => {
  try {
    const { status, details, quality } = req.body;
    const log = await CameraLog.findByIdAndUpdate(
      req.params.id,
      {
        ...(status && { status }),
        ...(details && { details }),
        ...(quality && { quality }),
      },
      { new: true }
    );
    res.json(log);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteCameraLog = async (req, res) => {
  try {
    await CameraLog.findByIdAndDelete(req.params.id);
    res.json({ message: 'Camera log deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
