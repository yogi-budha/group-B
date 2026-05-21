const FACE_CLASS = 'person';
const MOBILE_CLASSES = ['cell phone'];
const PAPER_CLASSES = ['book'];
const EARPHONE_CLASSES = ['headphones', 'earphones'];

const GAZE_NORMAL = 0.15;
const GAZE_WARNING = 0.30;
const HEAD_POSE_NORMAL = 0.20;
const HEAD_POSE_WARNING = 0.40;
const REPEAT_FRAME_THRESHOLD = 3;

const timestampIso = () => new Date().toISOString();

const buildEvent = ({ eventType, details, confidence = 0, cameraSource = 'front', snapshot = null, riskLevel = 'normal' }) => ({
  event_type: eventType,
  confidence,
  timestamp: timestampIso(),
  camera_source: cameraSource,
  details,
  snapshot,
  risk_level: riskLevel,
});

export const createLaptopState = () => ({
  lastCentroid: null,
  noPersonFrames: 0,
  gazeFrames: 0,
  gazeDirection: 'center',
  headPoseFrames: 0,
  headPoseDirection: 'center',
  headMoveFrames: 0,
});

const addDetectedObject = (predictions, classes, eventType, label, cameraSource, events) => {
  const found = predictions.filter(p => classes.includes(p.class) && p.score > 0.6);
  if (!found.length) return;
  const top = found.reduce((a, b) => (a.score > b.score ? a : b));
  events.push(buildEvent({
    eventType,
    details: `${label} detected (${Math.round(top.score * 100)}%)`,
    confidence: top.score,
    cameraSource,
  }));
};

export const analyzeLaptopWebcamEvents = ({
  predictions = [],
  brightness = null,
  state,
  videoWidth = 640,
  videoHeight = 480,
  cameraSource = 'front',
}) => {
  if (!state) state = createLaptopState();
  const events = [];
  const persons = predictions.filter(p => p.class === FACE_CLASS && p.score > 0.6);
  const lowLight = brightness !== null && brightness < 30;

  if (persons.length === 0) {
    state.noPersonFrames += 1;
    state.gazeAwayFrames = 0;
    state.headMoveFrames = 0;
    if (state.noPersonFrames >= 2) {
      events.push(buildEvent({
        eventType: 'person_absent',
        details: 'Person absent from webcam',
        confidence: 0,
        cameraSource,
      }));
    }
  } else {
    state.noPersonFrames = 0;
    const strongest = persons.reduce((a, b) => (a.score > b.score ? a : b));
    const [x, y, w, h] = strongest.bbox;
    const centroid = [x + w / 2, y + h / 2];
    const offsetX = Math.abs(centroid[0] - videoWidth / 2) / videoWidth;
    const offsetY = Math.abs(centroid[1] - videoHeight / 2) / videoHeight;

    if (persons.length > 1) {
      events.push(buildEvent({
        eventType: 'multiple_face',
        details: `${persons.length} people detected`,
        confidence: Math.max(...persons.map(p => p.score)),
        cameraSource,
      }));
    } else {
      events.push(buildEvent({
        eventType: 'face_detected',
        details: 'Single face detected',
        confidence: strongest.score,
        cameraSource,
      }));
    }

    const xRatio = (centroid[0] - videoWidth / 2) / videoWidth;
    const yRatio = (centroid[1] - videoHeight / 2) / videoHeight;
    const absX = Math.abs(xRatio);
    const absY = Math.abs(yRatio);

    let gazeDirection = 'center';
    let gazeRisk = 'normal';
    if (absX >= GAZE_WARNING || absY >= GAZE_WARNING) {
      gazeRisk = 'suspicious';
    } else if (absX >= GAZE_NORMAL || absY >= GAZE_NORMAL) {
      gazeRisk = 'warning';
    }
    if (xRatio < -GAZE_NORMAL) gazeDirection = 'left';
    else if (xRatio > GAZE_NORMAL) gazeDirection = 'right';
    else if (yRatio > GAZE_NORMAL) gazeDirection = 'down';

    const gazeEventType = gazeDirection === 'center' ? null : `looking_${gazeDirection}`;
    if (gazeEventType) {
      if (state.gazeDirection === gazeDirection) {
        state.gazeFrames += 1;
      } else {
        state.gazeDirection = gazeDirection;
        state.gazeFrames = 1;
      }
      if (state.gazeFrames >= REPEAT_FRAME_THRESHOLD) {
        events.push(buildEvent({
          eventType: gazeEventType,
          details: `Looking ${gazeDirection} repeatedly`,
          confidence: strongest.score,
          cameraSource,
          riskLevel: gazeRisk,
        }));
      }
    } else {
      state.gazeDirection = 'center';
      state.gazeFrames = 0;
    }

    let headPoseDirection = 'center';
    let headPoseRisk = 'normal';
    if (absX >= HEAD_POSE_WARNING || absY >= HEAD_POSE_WARNING) {
      headPoseRisk = 'suspicious';
    } else if (absX >= HEAD_POSE_NORMAL || absY >= HEAD_POSE_NORMAL) {
      headPoseRisk = 'warning';
    }
    if (xRatio < -HEAD_POSE_NORMAL) headPoseDirection = 'left';
    else if (xRatio > HEAD_POSE_NORMAL) headPoseDirection = 'right';
    else if (yRatio > HEAD_POSE_NORMAL) headPoseDirection = 'down';

    if (state.lastCentroid) {
      const dx = Math.abs(centroid[0] - state.lastCentroid[0]);
      const dy = Math.abs(centroid[1] - state.lastCentroid[1]);
      if (dx > w * 0.35 || dy > h * 0.45) {
        state.headMoveFrames += 1;
      } else {
        state.headMoveFrames = 0;
      }
      if (state.headMoveFrames >= 2) {
        events.push(buildEvent({
          eventType: 'head_movement',
          details: 'Excessive head movement detected',
          confidence: strongest.score,
          cameraSource,
          riskLevel: headPoseRisk,
        }));
      }
    }

    if (headPoseDirection !== 'center') {
      if (state.headPoseDirection === headPoseDirection) {
        state.headPoseFrames += 1;
      } else {
        state.headPoseDirection = headPoseDirection;
        state.headPoseFrames = 1;
      }
      if (state.headPoseFrames >= REPEAT_FRAME_THRESHOLD) {
        events.push(buildEvent({
          eventType: `head_${headPoseDirection}`,
          details: `Head pose looks ${headPoseDirection} repeatedly`,
          confidence: strongest.score,
          cameraSource,
          riskLevel: headPoseRisk,
        }));
      }
    } else {
      state.headPoseDirection = 'center';
      state.headPoseFrames = 0;
    }

    state.lastCentroid = centroid;
    if (lowLight) {
      events.push(buildEvent({
        eventType: 'camera_dark',
        details: 'Laptop webcam is too dark',
        confidence: 0,
        cameraSource,
      }));
    }
  }

  addDetectedObject(predictions, MOBILE_CLASSES, 'mobile_detected', 'Mobile', cameraSource, events);
  addDetectedObject(predictions, PAPER_CLASSES, 'book_detected', 'Book', cameraSource, events);
  addDetectedObject(predictions, PAPER_CLASSES, 'paper_detected', 'Paper or book', cameraSource, events);
  addDetectedObject(predictions, EARPHONE_CLASSES, 'earphone_detected', 'Earphones', cameraSource, events);

  return events;
};
