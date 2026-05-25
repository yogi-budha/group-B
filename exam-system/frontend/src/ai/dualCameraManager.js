const FACE_CLASS = 'person';
const MOBILE_CLASSES = ['cell phone'];
const PAPER_CLASSES = ['book'];
const EARPHONE_CLASSES = ['headphones', 'earphones'];

const MIN_PERSON_SCORE = 0.65;
const MIN_OBJECT_SCORE = 0.75;
const LOW_LIGHT_THRESHOLD = 32;
const LOW_LIGHT_FRAME_THRESHOLD = 3;
const MISSING_FRAME_THRESHOLD = 4;
const MULTIPLE_FACE_FRAME_THRESHOLD = 2;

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
  noPersonFrames: 0,
  lowLightFrames: 0,
  multipleFaceFrames: 0,
});

export const createSecondaryState = () => ({
  lastCentroid: null,
  missingFrames: 0,
  multiplePersonFrames: 0,
  handMoveFrames: 0,
  lastPersonCount: 0,
});

const addDetectedObject = (predictions, classes, eventType, label, cameraSource, events) => {
  const found = predictions.filter(p => classes.includes(p.class) && p.score >= MIN_OBJECT_SCORE);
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
  const persons = predictions.filter(p => p.class === FACE_CLASS && p.score >= MIN_PERSON_SCORE);
  const lowLight = brightness !== null && brightness < LOW_LIGHT_THRESHOLD;

  if (persons.length === 0) {
    state.noPersonFrames += 1;
    state.lowLightFrames = 0;
    if (state.noPersonFrames >= MISSING_FRAME_THRESHOLD) {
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

    // FOCUS: Detect multiple faces
    if (persons.length > 1) {
      state.multipleFaceFrames += 1;
      if (state.multipleFaceFrames >= MULTIPLE_FACE_FRAME_THRESHOLD) {
        events.push(buildEvent({
          eventType: 'multiple_face',
          details: `${persons.length} people detected`,
          confidence: Math.max(...persons.map(p => p.score)),
          cameraSource,
        }));
        state.multipleFaceFrames = 0;
      }
    } else {
      state.multipleFaceFrames = 0;
    }

    // Head movement detection removed - focus on multiple face detection only
    if (lowLight) {
      state.lowLightFrames += 1;
      if (state.lowLightFrames >= LOW_LIGHT_FRAME_THRESHOLD) {
        events.push(buildEvent({
          eventType: 'camera_dark',
          details: 'Laptop webcam is too dark',
          confidence: 0,
          cameraSource,
        }));
      }
    } else {
      state.lowLightFrames = 0;
    }
  }

  addDetectedObject(predictions, MOBILE_CLASSES, 'mobile_detected', 'Mobile', cameraSource, events);
  addDetectedObject(predictions, PAPER_CLASSES, 'book_detected', 'Book', cameraSource, events);
  addDetectedObject(predictions, PAPER_CLASSES, 'paper_detected', 'Paper or book', cameraSource, events);
  addDetectedObject(predictions, EARPHONE_CLASSES, 'earphone_detected', 'Earphones', cameraSource, events);

  return events;
};

export const analyzePhoneCctvEvents = ({
  predictions = [],
  state,
  videoWidth = 640,
  videoHeight = 480,
  cameraSource = 'side',
}) => {
  if (!state) state = createSecondaryState();
  const events = [];
  const persons = predictions.filter(p => p.class === FACE_CLASS && p.score >= MIN_PERSON_SCORE);

  if (persons.length === 0) {
    state.missingFrames += 1;
    state.multiplePersonFrames = 0;
    if (state.missingFrames >= MISSING_FRAME_THRESHOLD) {
      events.push(buildEvent({
        eventType: 'leaving_seat',
        details: 'No person seen in side camera',
        confidence: 0,
        cameraSource,
      }));
    }
  } else {
    state.missingFrames = 0;
    if (persons.length > 1) {
      state.multiplePersonFrames += 1;
      if (state.multiplePersonFrames >= MULTIPLE_FACE_FRAME_THRESHOLD) {
        events.push(buildEvent({
          eventType: 'multiple_person_side',
          details: 'Multiple people detected in side view',
          confidence: Math.max(...persons.map(p => p.score)),
          cameraSource,
        }));
      }
    } else {
      state.multiplePersonFrames = 0;
    }

    const largest = persons.reduce((a, b) => (a.bbox[2] * a.bbox[3] > b.bbox[2] * b.bbox[3] ? a : b));
    const [x, y, w, h] = largest.bbox;
    const centroid = [x + w / 2, y + h / 2];
    const xRatio = (centroid[0] - videoWidth / 2) / videoWidth;
    const absX = Math.abs(xRatio);

    if (state.lastCentroid) {
      const dx = Math.abs(centroid[0] - state.lastCentroid[0]);
      const dy = Math.abs(centroid[1] - state.lastCentroid[1]);
      if (dx > w * 0.25 || dy > h * 0.3) {
        state.handMoveFrames += 1;
      } else {
        state.handMoveFrames = 0;
      }
      if (state.handMoveFrames >= 2) {
        events.push(buildEvent({
          eventType: 'hand_movement',
          details: 'Rapid hand movement detected in side camera',
          confidence: largest.score,
          cameraSource,
        }));
      }
    }

    if (largest.bbox[2] < largest.bbox[3] * 0.9 && (xRatio < -0.28 || xRatio > 0.28)) {
      events.push(buildEvent({
        eventType: 'side_face',
        details: 'Side-facing posture detected on secondary camera',
        confidence: largest.score,
        cameraSource,
      }));
    }

    state.lastCentroid = centroid;
  }

  addDetectedObject(predictions, MOBILE_CLASSES, 'phone_detected', 'Phone', cameraSource, events);
  addDetectedObject(predictions, PAPER_CLASSES, 'book_detected', 'Book', cameraSource, events);
  addDetectedObject(predictions, PAPER_CLASSES, 'paper_detected', 'Paper or book', cameraSource, events);
  addDetectedObject(predictions, EARPHONE_CLASSES, 'earphone_detected', 'Earphones', cameraSource, events);

  if (predictions.some(p => p.class !== FACE_CLASS && !MOBILE_CLASSES.includes(p.class) && !PAPER_CLASSES.includes(p.class) && !EARPHONE_CLASSES.includes(p.class) && p.score > 0.6)) {
    events.push(buildEvent({
      eventType: 'unauthorized_object',
      details: 'Possible unauthorized object detected in side camera',
      confidence: Math.max(...predictions.map(p => p.score)),
      cameraSource,
    }));
  }

  return events;
};

export const mergeCameraEvents = (frontEvents, sideEvents) => {
  const combined = [...(frontEvents || []), ...(sideEvents || [])];
  const seen = new Set();
  return combined.filter((event) => {
    const key = `${event.event_type}:${event.camera_source}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};
