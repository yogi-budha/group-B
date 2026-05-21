const { normalizePayload, isAlertEvent, buildEventResponse, createViolationForEvent } = require('../services/cheatingEngine');

exports.processEvent = async (req, res) => {
  try {
    const event = normalizePayload(req.body);
    if (!event.event_type) {
      return res.status(400).json({ message: 'Missing event_type' });
    }
    if (!event.examId) {
      return res.status(400).json({ message: 'Missing examId' });
    }

    const response = buildEventResponse({
      event_type: event.event_type,
      confidence: event.confidence,
      timestamp: event.timestamp,
      studentId: req.user._id,
      camera_source: event.camera_source,
    });

    if (isAlertEvent(event.event_type)) {
      const violation = await createViolationForEvent(req.user._id, event.examId, event);
      req.io.to(`exam-${event.examId}`).emit('new-violation', {
        ...violation.toObject(),
        studentName: req.user.name,
      });
      req.io.to('admin-monitor').emit('new-violation', {
        ...violation.toObject(),
        studentName: req.user.name,
      });
    }

    return res.json(response);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};