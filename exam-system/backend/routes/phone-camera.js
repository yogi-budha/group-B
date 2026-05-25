/**
 * Phone Camera Routes
 * No authentication required - uses session code validation
 */

const express = require('express');
const router = express.Router();
const {
  receivePhoneFrame,
  closePhoneSession,
  getPhoneStreamStatus,
} = require('../controllers/phoneCameraController');
const { auth } = require('../middleware/auth');

// Authenticated phone camera events for mobile devices
router.post('/frame', auth, receivePhoneFrame);
router.post('/close', auth, closePhoneSession);
router.get('/status/:examId', auth, getPhoneStreamStatus);

module.exports = router;
