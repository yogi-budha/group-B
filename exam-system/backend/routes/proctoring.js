const express = require('express');
const router = express.Router();
const { processEvent, processFrontCameraFrame } = require('../controllers/proctoringController');
const { processSecondaryCameraFrame } = require('../controllers/secondaryCameraController');
const { auth, authorize } = require('../middleware/auth');

// Used by the frontend proctoring component to report detected issues (mobile phones, multiple people, etc.)
router.use(auth);
router.post('/violation', authorize('student'), processEvent);
router.post('/frame', authorize('student'), processFrontCameraFrame);
router.post('/secondary-camera', authorize('student'), processSecondaryCameraFrame);

module.exports = router;
