const Event = require('../models/Event');

exports.logEvent = async (req, res) => {
  try {
    console.log('[EVENT] logEvent payload:', req.body);
    const { studentId, examId, eventType, category, cameraSource, confidence, severity, details, metadata, isSuspicious } = req.body;
    const event = await Event.create({
      studentId,
      examId,
      eventType,
      category: category || 'detection',
      cameraSource: cameraSource || 'front',
      confidence: confidence || 0,
      severity: severity || 'medium',
      isSuspicious: isSuspicious || false,
      details,
      metadata,
      timestamp: new Date(),
      processedAt: new Date(),
    });
    console.log('[EVENT] Created event:', event._id.toString());
    res.status(201).json(event);
  } catch (err) {
    console.error('[EVENT] logEvent error:', err.message);
    res.status(400).json({ message: err.message });
  }
};

exports.getEventsByExam = async (req, res) => {
  try {
    const { examId } = req.params;
    const { limit = 100, skip = 0, isSuspicious } = req.query;
    const filter = { examId };
    if (isSuspicious === 'true') filter.isSuspicious = true;

    const events = await Event.find(filter)
      .populate('studentId', 'name email')
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ timestamp: -1 });

    const total = await Event.countDocuments(filter);
    res.json({ events, total, limit: parseInt(limit), skip: parseInt(skip) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getEventsByStudent = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { examId, limit = 100, skip = 0 } = req.query;
    const filter = { studentId };
    if (examId) filter.examId = examId;

    const events = await Event.find(filter)
      .populate('examId', 'title')
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ timestamp: -1 });

    const total = await Event.countDocuments(filter);
    res.json({ events, total, limit: parseInt(limit), skip: parseInt(skip) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getSuspiciousEvents = async (req, res) => {
  try {
    const { limit = 50, skip = 0 } = req.query;
    const events = await Event.find({ isSuspicious: true })
      .populate('studentId', 'name email')
      .populate('examId', 'title')
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ timestamp: -1 });

    const total = await Event.countDocuments({ isSuspicious: true });
    res.json({ events, total, limit: parseInt(limit), skip: parseInt(skip) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getEventById = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id)
      .populate('studentId')
      .populate('examId');
    if (!event) return res.status(404).json({ message: 'Event not found' });
    res.json(event);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updateEvent = async (req, res) => {
  try {
    const { isSuspicious, severity, details } = req.body;
    const event = await Event.findByIdAndUpdate(
      req.params.id,
      {
        ...(typeof isSuspicious === 'boolean' && { isSuspicious }),
        ...(severity && { severity }),
        ...(details && { details }),
        processedAt: new Date(),
      },
      { new: true }
    );
    res.json(event);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getEventStats = async (req, res) => {
  try {
    const { examId, studentId } = req.query;
    const filter = {};
    if (examId) filter.examId = examId;
    if (studentId) filter.studentId = studentId;

    const [totalEvents, suspiciousEvents, highSeverityEvents] = await Promise.all([
      Event.countDocuments(filter),
      Event.countDocuments({ ...filter, isSuspicious: true }),
      Event.countDocuments({ ...filter, severity: 'high' }),
    ]);

    const events = await Event.aggregate([
      { $match: filter },
      { $group: { _id: '$eventType', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);

    res.json({
      totalEvents,
      suspiciousEvents,
      highSeverityEvents,
      eventsByType: events,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteEvent = async (req, res) => {
  try {
    await Event.findByIdAndDelete(req.params.id);
    res.json({ message: 'Event deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
