const { isAlertEvent, createViolationForEvent, buildEventResponse } = require('../services/cheatingEngine');
const { analyzeSecondaryCameraFrame } = require('../services/secondaryCameraEngine');
const Event = require('../models/Event');

exports.processSecondaryCameraFrame = async (req, res) => {
  try {
    console.log('[SECONDARY_CAMERA] processSecondaryCameraFrame request:', {
      userId: req.user?._id,
      examId: req.body.examId || req.body.exam_id,
      cameraSource: req.body.camera_source || req.body.cameraSource || req.body.source,
      hasFrame: Boolean(req.body.frame || req.body.image || req.body.snapshot),
    });

    const examId = req.body.examId || req.body.exam_id;
    const frameData = req.body.frame || req.body.image || req.body.snapshot;
    const source = req.body.camera_source || req.body.cameraSource || req.body.source || 'phone';

    if (!examId) {
      return res.status(400).json({ message: 'Missing examId' });
    }
    if (!frameData) {
      return res.status(400).json({ message: 'Missing frame image data' });
    }

    const events = await analyzeSecondaryCameraFrame({
      examId,
      studentId: req.user._id,
      frameData,
      cameraSource: source,
    });

    const processedEvents = [];
    for (const event of events) {
      const savedEvent = await Event.create({
        studentId: req.user._id,
        examId,
        eventType: event.event_type,
        category: 'detection',
        cameraSource: event.camera_source || event.cameraSource || 'side',
        confidence: event.confidence,
        severity: isAlertEvent(event.event_type) ? 'high' : 'medium',
        isSuspicious: isAlertEvent(event.event_type),
        details: event.details,
        metadata: event.metadata,
        timestamp: event.timestamp || new Date(),
        processedAt: new Date(),
      });
      console.log('[SECONDARY_CAMERA] Saved event record:', savedEvent._id.toString());

      if (isAlertEvent(event.event_type)) {
        const violation = await createViolationForEvent(req.user._id, examId, event);
        const payload = {
          ...violation.toObject(),
          studentName: req.user.name,
        };
        req.io.to(`exam-${examId}`).emit('new-violation', payload);
        req.io.to('admin-monitor').emit('new-violation', payload);
      }
      processedEvents.push({
        ...event,
        alert: isAlertEvent(event.event_type),
      });
    }

    return res.json({ examId, camera_source: source, events: processedEvents });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};
