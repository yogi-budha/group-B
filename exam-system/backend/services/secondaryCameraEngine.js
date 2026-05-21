const SECONDARY_CAMERA_SERVICE_URL = process.env.SECONDARY_CAMERA_SERVICE_URL || 'http://127.0.0.1:5010/analyze';

const analyzeSecondaryCameraFrame = async ({ examId, studentId, frameData, cameraSource = 'phone' }) => {
  if (!examId || !studentId || !frameData) {
    throw new Error('Missing analysis payload for secondary camera');
  }

  const response = await fetch(SECONDARY_CAMERA_SERVICE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ examId, studentId, frameData, cameraSource }),
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Secondary camera analysis failed: ${response.status} ${message}`);
  }

  const data = await response.json();
  return Array.isArray(data.events) ? data.events : [];
};

module.exports = {
  analyzeSecondaryCameraFrame,
};
