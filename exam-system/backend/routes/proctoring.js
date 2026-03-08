const express = require('express');
const router = express.Router();
const { logViolation } = require('../controllers/violationController');
const { auth, authorize } = require('../middleware/auth');

// Used by the frontend proctoring component to report detected issues (mobile phones, multiple people, etc.)
router.use(auth);
router.post('/violation', authorize('student'), logViolation);

module.exports = router;
