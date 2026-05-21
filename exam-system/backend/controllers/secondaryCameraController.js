const { isAlertEvent, createViolationForEvent, buildEventResponse } = require('../services/cheatingEngine');
const { analyzeSecondaryCameraFrame } = require('../services/secondaryCameraEngine');

exports.processSecondaryCameraFrame = async (req, res) => {
  try {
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
