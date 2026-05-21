const Violation = require('../models/Violation');
const evidenceService = require('./evidenceService');

const ALERT_EVENTS = new Set([
  'multiple_face',
  'mobile_detected',
  'book_detected',
  'paper_detected',
  'person_absent',
  'head_movement',
  'head_left',
  'head_right',
  'head_down',
  'looking_left',
  'looking_right',
  'looking_down',
  'gaze_away',
  'hidden_paper',
  'hand_movement',
  'side_face',
  'unauthorized_object',
]);

const SEVERITY_MAP = {
  multiple_face: 'high',
  mobile_detected: 'high',
  book_detected: 'medium',
  paper_detected: 'medium',
  person_absent: 'high',
  head_movement: 'medium',
  head_left: 'medium',
  head_right: 'medium',
  head_down: 'medium',
  looking_left: 'medium',
  looking_right: 'medium',
  looking_down: 'medium',
  gaze_away: 'medium',
  hidden_paper: 'high',
  hand_movement: 'medium',
  side_face: 'medium',
  unauthorized_object: 'high',
};

const TYPE_MAP = {
  multiple_face: 'multiple_face',
  mobile_detected: 'object_detected',
  book_detected: 'object_detected',
  paper_detected: 'object_detected',
  person_absent: 'no_face',
  head_movement: 'movement_detected',
  head_left: 'movement_detected',
  head_right: 'movement_detected',
  head_down: 'movement_detected',
  looking_left: 'movement_detected',
  looking_right: 'movement_detected',
  looking_down: 'movement_detected',
  gaze_away: 'movement_detected',
  hidden_paper: 'object_detected',
  hand_movement: 'movement_detected',
  side_face: 'side_activity',
  unauthorized_object: 'suspicious_object',
};

const normalizePayload = (body) => {
  const eventType = body.event_type || body.eventType || body.type;
  const cameraSource = body.camera_source || body.cameraSource || body.source || 'front';
  return {
    examId: body.examId || body.exam_id || null,
    event_type: eventType,
    details: body.details || body.message || `${eventType || 'event'} detected`,
    confidence: typeof body.confidence === 'number' ? body.confidence : parseFloat(body.confidence) || 0,
    timestamp: body.timestamp || new Date().toISOString(),
    camera_source: cameraSource,
    snapshot: body.snapshot || null,
    evidence_video: body.evidence_video || body.evidenceVideo || body.video || null,
  };
};

const isAlertEvent = (eventType) => ALERT_EVENTS.has(eventType);

const buildEventResponse = ({ event_type, confidence, timestamp, studentId, camera_source }) => ({
  event_type,
  confidence,
  timestamp,
  student_id: studentId,
  camera_source,
});

const createViolationForEvent = async (userId, examId, event) => {
  const violationType = TYPE_MAP[event.event_type] || 'movement_detected';
  const severity = SEVERITY_MAP[event.event_type] || 'medium';

  const evidence = await evidenceService.saveEvidence({
    eventType: event.event_type,
    examId,
    userId,
    snapshot: event.snapshot,
    video: event.evidence_video,
  });

  const violation = await Violation.create({
    studentId: userId,
    examId,
    type: violationType,
    eventType: event.event_type,
    confidence: event.confidence,
    severity,
    details: event.details,
    snapshot: event.snapshot,
    evidenceImagePath: evidence.evidenceImagePath,
    evidenceVideoPath: evidence.evidenceVideoPath,
    evidenceTimestamp: evidence.evidenceTimestamp,
    source: event.camera_source,
  });

  return violation;
};

module.exports = {
  normalizePayload,
  isAlertEvent,
  buildEventResponse,
  createViolationForEvent,
};