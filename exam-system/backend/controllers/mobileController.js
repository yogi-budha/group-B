/**
 * ==================================================================================
 * MOBILE DEVICE CONTROLLER - QR Code & Token Management
 * ==================================================================================
 * 
 * Purpose:
 *   - Generate secure pairing tokens for mobile devices
 *   - Validate tokens when mobile connects
 *   - Manage mobile device sessions
 * 
 * Endpoints:
 *   POST /api/exams/:examId/generate-mobile-token - Generate QR code token
 *   POST /api/mobile/validate-token - Validate token
 * 
 * ==================================================================================
 */

const jwt = require('jsonwebtoken');
const Exam = require('../models/Exam');

/**
 * Generate mobile pairing token
 * Called when student starts exam and requests QR code
 */
exports.generateMobileToken = async (req, res) => {
  try {
    const { examId } = req.params;
    const { userId } = req.body;
    const authUserId = req.user?.id;

    console.log('[MOBILE] generateMobileToken called:', { examId, userId, authUserId });

    if (!examId || !userId) {
      console.warn('[MOBILE] Missing parameters:', { examId, userId });
      return res.status(400).json({ error: 'Missing examId or userId' });
    }

    // Verify that requesting user is the student trying to pair
    if (authUserId !== userId) {
      console.warn('[MOBILE] User mismatch:', { authUserId, userId });
      return res.status(403).json({ error: 'Can only generate token for your own mobile device' });
    }

    // Verify exam exists
    const exam = await Exam.findById(examId);
    if (!exam) {
      console.warn('[MOBILE] Exam not found:', examId);
      return res.status(404).json({ error: 'Exam not found' });
    }

    // Generate JWT token with short expiration (5 minutes)
    const token = jwt.sign(
      {
        type: 'mobile-pairing',
        examId,
        userId,
        role: 'mobile',
        deviceId: `mobile-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      },
      process.env.JWT_SECRET || 'exam-system-secret',
      { expiresIn: '5m' } // Token valid for 5 minutes
    );

    console.log(`[MOBILE] Generated token for user ${userId} exam ${examId}`);

    return res.json({
      token,
      examId,
      userId,
      expiresIn: 5 * 60, // 5 minutes in seconds
      message: 'Mobile pairing token generated successfully',
    });
  } catch (error) {
    console.error('[MOBILE] Error generating token:', error);
    return res.status(500).json({ error: 'Failed to generate mobile token', details: error.message });
  }
};

/**
 * Validate mobile pairing token
 * Called when mobile device connects via QR code
 */
exports.validateMobileToken = async (req, res) => {
  try {
    const { token, examId } = req.body;

    if (!token || !examId) {
      return res.status(400).json({
        valid: false,
        error: 'Missing token or examId',
      });
    }

    // Verify JWT token
    let decoded;
    try {
      decoded = jwt.verify(
        token,
        process.env.JWT_SECRET || 'exam-system-secret'
      );
    } catch (err) {
      return res.status(401).json({
        valid: false,
        error: 'Invalid or expired pairing token. Please scan a new QR code.',
      });
    }

    // Verify token type and exam ID
    if (decoded.type !== 'mobile-pairing' || decoded.examId !== examId) {
      return res.status(401).json({
        valid: false,
        error: 'Token does not match exam. Please scan the correct QR code.',
      });
    }

    // Verify exam exists
    const exam = await Exam.findById(examId);
    if (!exam) {
      return res.status(404).json({
        valid: false,
        error: 'Exam not found',
      });
    }

    console.log(`[MOBILE] Validated token for user ${decoded.userId} exam ${examId}`);

    return res.json({
      valid: true,
      userId: decoded.userId,
      examId: decoded.examId,
      role: 'mobile',
      deviceId: decoded.deviceId,
      message: 'Token validated successfully',
    });
  } catch (error) {
    console.error('[MOBILE] Error validating token:', error);
    return res.status(500).json({
      valid: false,
      error: 'Server error while validating token',
    });
  }
};

/**
 * Get mobile connection status for an exam
 * Shows if mobile is currently connected
 */
exports.getMobileStatus = async (req, res) => {
  try {
    const { examId } = req.params;
    const userId = req.user?.id;

    if (!examId || !userId) {
      return res.status(400).json({ error: 'Missing examId or userId' });
    }

    // This would require tracking mobile connections in memory or database
    // For now, return placeholder
    return res.json({
      examId,
      userId,
      mobileConnected: false,
      lastConnection: null,
      message: 'Use Socket.IO for real-time mobile status',
    });
  } catch (error) {
    console.error('[MOBILE] Error getting mobile status:', error);
    return res.status(500).json({ error: 'Failed to get mobile status' });
  }
};
