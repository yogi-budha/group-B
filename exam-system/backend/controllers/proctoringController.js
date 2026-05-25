const { normalizePayload, isAlertEvent, buildEventResponse, createViolationForEvent } = require('../services/cheatingEngine');
const Event = require('../models/Event');

exports.processEvent = async (req, res) => {
  try {
    console.log('[PROCTORING] processEvent request:', {
      userId: req.user?._id,
      examId: req.body.examId || req.body.exam_id,
      eventType: req.body.event_type || req.body.eventType || req.body.type,
      bodySummary: JSON.stringify(req.body).slice(0, 200),
    });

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

    const savedEvent = await Event.create({
      studentId: req.user._id,
      examId: event.examId,
      eventType: event.event_type,
      category: 'detection',
      cameraSource: event.camera_source || 'front',
      confidence: event.confidence,
      severity: isAlertEvent(event.event_type) ? 'high' : 'medium',
      isSuspicious: isAlertEvent(event.event_type),
      details: event.details,
      metadata: event.metadata,
      timestamp: event.timestamp || new Date(),
      processedAt: new Date(),
    });
    console.log('[PROCTORING] Saved event record:', savedEvent._id.toString());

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

/**
 * Process front camera frame for server-side analysis
 * Receives compressed frames from frontend streaming pipeline
 */
exports.processFrontCameraFrame = async (req, res) => {
  try {
    const { sessionId, examId, frame, timestamp, dimensions, metadata } = req.body;
    const studentId = req.user._id;

    if (!sessionId || !examId || !frame) {
      return res.status(400).json({ message: 'Missing required frame data' });
    }

    // Optional: Store frame in database for later analysis
    // This is useful for:
    // 1. Server-side AI re-analysis
    // 2. Evidence storage
    // 3. Training data collection

    // Emit frame to admin monitors for real-time dashboard
    req.io.to(`exam-${examId}`).emit('front-camera-frame', {
      studentId,
      sessionId,
      timestamp,
      dimensions,
      source: 'front-camera',
    });

    // Log frame metadata if needed
    console.log(`Frame received from ${studentId} in session ${sessionId}`, {
      timestamp,
      dimensions,
      metadata,
    });

    return res.json({
      status: 'received',
      frameId: `${sessionId}-${timestamp}`,
      studentId,
    });
  } catch (err) {
    console.error('Frame processing error:', err);
    res.status(500).json({ message: err.message });
  }
};
