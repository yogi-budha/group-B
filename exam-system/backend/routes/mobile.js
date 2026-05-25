/**
 * ==================================================================================
 * MOBILE ROUTES - QR Code & Pairing Endpoints
 * ==================================================================================
 */

const express = require('express');
const router = express.Router({ mergeParams: true });
const {
  generateMobileToken,
  validateMobileToken,
  getMobileStatus,
} = require('../controllers/mobileController');
const { auth } = require('../middleware/auth');

/**
 * POST /api/exams/:examId/generate-mobile-token
 * Generate QR code pairing token
 * Auth: Required (student must be authenticated)
 */
router.post('/:examId/generate-mobile-token', auth, generateMobileToken);

/**
 * POST /api/mobile/validate-token
 * Validate mobile pairing token
 * Auth: Not required (mobile might not have session yet)
 */
router.post('/validate-token', validateMobileToken);

/**
 * GET /api/mobile/status/:examId
 * Get mobile connection status
 * Auth: Required
 */
router.get('/status/:examId', auth, getMobileStatus);

module.exports = router;
