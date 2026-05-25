/**
 * Phone Camera Controller
 * Handles authenticated phone camera connection and frame reception
 */

/**
 * Receive phone camera frame using authenticated student session
 */
exports.receivePhoneFrame = async (req, res) => {
  try {
    const { examId, frame, timestamp, dimensions, metadata, sessionId } = req.body;
    const studentId = req.user?._id?.toString();

    if (!examId) {
      return res.status(400).json({ message: 'Missing examId' });
    }

    if (!studentId) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    if (!frame) {
      return res.status(400).json({ message: 'Missing frame data' });
    }

    const payload = {
      studentId,
      examId,
      sessionId: sessionId || null,
      timestamp: timestamp || Date.now(),
      dimensions,
      source: 'phone-camera',
      metadata: {
        ...(metadata || {}),
        studentId,
        camera_source: 'phone-camera',
      },
    };

    req.io.to(`exam-${examId}`).emit('phone-camera-frame', payload);
    req.io.to(`user-${studentId}`).emit('phone-camera-frame', payload);

    console.log(`Phone frame received from ${studentId} in exam ${examId}`);

    return res.json({
      status: 'received',
      examId,
      studentId,
      sessionId: payload.sessionId,
      timestamp: payload.timestamp,
    });
  } catch (err) {
    console.error('Phone frame reception error:', err);
    res.status(500).json({ message: err.message });
  }
};

/**
 * Close phone camera stream when user leaves mobile camera page
 */
exports.closePhoneSession = async (req, res) => {
  try {
    const { examId } = req.body;
    const studentId = req.user?._id?.toString();

    if (!examId) {
      return res.status(400).json({ message: 'Missing examId' });
    }

    if (!studentId) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    req.io.to(`exam-${examId}`).emit('phone-camera-disconnected', {
      examId,
      studentId,
      timestamp: new Date().toISOString(),
    });

    return res.json({
      status: 'closed',
      examId,
      studentId,
    });
  } catch (err) {
    console.error('Close session error:', err);
    res.status(500).json({ message: err.message });
  }
};

/**
 * Get active phone camera stream status for authenticated student and exam
 */
exports.getPhoneStreamStatus = async (req, res) => {
  try {
    const { examId } = req.params;
    const studentId = req.user?._id?.toString();

    if (!examId) {
      return res.status(400).json({ message: 'Missing examId' });
    }

    if (!studentId) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    return res.json({
      examId,
      studentId,
      mobileConnected: true,
      timestamp: new Date().toISOString(),
      message: 'Phone camera stream status is available via Socket.IO events',
    });
  } catch (err) {
    console.error('Get status error:', err);
    res.status(500).json({ message: err.message });
  }
};
