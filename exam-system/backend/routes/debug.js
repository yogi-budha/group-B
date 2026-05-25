const express = require('express');
const router = express.Router();

router.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    service: 'ExamShield backend',
    timestamp: new Date().toISOString(),
  });
});

router.get('/routes', (req, res) => {
  res.json({
    availableRoutes: [
      '/api/exams',
      '/api/events',
      '/api/evidence',
      '/api/proctoring/violation',
      '/api/proctoring/frame',
      '/api/proctoring/secondary-camera',
      '/api/debug/health',
      '/api/debug/routes',
    ],
  });
});

module.exports = router;
