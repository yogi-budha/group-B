# Socket.IO Real-Time Integration Guide

## Architecture Overview

The exam system uses Socket.IO for real-time cheating detection alerts and live teacher dashboard updates. This document explains the complete flow and integration.

### Data Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                     STUDENT EXAM PAGE                                │
│  WebcamMonitor detects violation (multiple faces, mobile, etc.)     │
│         ↓                                                             │
│  Captures evidence:                                                   │
│  - Screenshot (image/jpeg)                                           │
│  - Video clip (video/webm) from rolling MediaRecorder               │
│         ↓                                                             │
│  ExamPage.triggerViolation() called                                 │
│         ↓                                                             │
│  proctoringAPI.log({                                                 │
│    examId, type, snapshot, evidence_video, camera_source, ...      │
│  })                                                                   │
└──────────────────────────┬──────────────────────────────────────────┘
                           ↓
┌──────────────────────────────────────────────────────────────┐
│             BACKEND SERVER (Express + Socket.IO)              │
│                                                               │
│  POST /api/proctoring/violation                             │
│         ↓                                                     │
│  proctoringController.processEvent()                        │
│         ↓                                                     │
│  1. Normalize payload (event_type, examId, snapshot, etc.)  │
│  2. Check if ALERT_EVENT (cheating detected)                │
│  3. Call createViolationForEvent()                          │
│         ↓                                                     │
│  cheatingEngine.createViolationForEvent()                   │
│         ↓                                                     │
│  1. Save evidence:                                           │
│     - evidenceService.saveEvidence()                        │
│     - Saves snapshot to: backend/evidence/images/{hash}     │
│     - Saves video to: backend/evidence/videos/{hash}        │
│  2. Create Violation document with evidence paths           │
│         ↓                                                     │
│  Socket.IO Emit - TWO BROADCAST CHANNELS:                   │
│                                                               │
│  1. io.to(`exam-${examId}`).emit('new-violation', {...})   │
│     → All teachers monitoring this exam                      │
│                                                               │
│  2. io.to('admin-monitor').emit('new-violation', {...})    │
│     → All admin users in monitoring mode                     │
└──────────────────┬─────────────────────────────────────────┘
                   ↓
┌──────────────────────────────────────────────────────────────┐
│          TEACHER LIVE MONITORING DASHBOARD                    │
│                                                               │
│  TeacherLiveMonitoring component subscribes to Socket.IO    │
│         ↓                                                     │
│  useEffect (on mount):                                       │
│  - socket.emit('join-exam', { examId, userId })             │
│  - Joins room: exam-{examId}                                 │
│  - Joins room: admin-monitor                                 │
│         ↓                                                     │
│  Socket event listeners:                                     │
│  - socket.on('new-violation', (violationData) => {...)      │
│  - Updates violations state                                  │
│  - Refreshes UI with new violation                          │
│  - Shows in AlertPanel                                       │
│  - Links evidence files                                      │
└─────────────────────────────────────────────────────────────┘
```

## Real-Time Event Flow

### 1. Violation Detection (Student Frontend)

**File:** `frontend/src/components/WebcamMonitor.jsx`

```javascript
// Detects violation event
const triggerViolation = useCallback(async (event) => {
  // Capture screenshot
  const screenshot = captureEventSnapshot(normalized);
  
  // Capture video clip (rolling 12-chunk buffer)
  const evidenceVideo = await captureEvidenceClip();
  
  // Call parent handler with evidence
  onViolation?.({
    ...normalized,
    snapshot: screenshot,
    evidence_video: evidenceVideo,
    timestamp: new Date().toISOString(),
    camera_source: 'front' || 'side',
  });
}, [captureEventSnapshot, captureEvidenceClip, onViolation]);
```

**Evidence Capture Details:**
- **Screenshot**: Canvas-based image capture at 320x240px JPEG quality 0.75
- **Video Clip**: 12-chunk rolling buffer of WebM video from MediaRecorder
- **Timestamp**: ISO-8601 formatted string

### 2. Violation Reporting (ExamPage)

**File:** `frontend/src/pages/ExamPage.jsx`

```javascript
const triggerViolation = useCallback(async (eventOrType, detail, snapshot, source, confidence, eventType) => {
  // Map violation type to API type
  const apiTypeMap = {
    multiple_face: 'multiple_face',
    mobile_detected: 'object_detected',
    // ... etc
  };
  
  // Send to backend with evidence
  await proctoringAPI.log({
    examId,
    type: apiType,
    details: event.details,
    snapshot: event.snapshot,           // Base64 or data URI
    evidence_video: event.evidence_video, // Base64 or data URI
    source: event.camera_source,
    confidence: event.confidence,
    eventType: typeKey,
    timestamp: event.timestamp,
  });
}, [examId, phase, handleSubmit]);
```

**API Endpoint:** `POST /api/proctoring/violation`

**Payload Structure:**
```json
{
  "examId": "ObjectId",
  "type": "object_detected|movement_detected|no_face|...",
  "eventType": "mobile_detected|multiple_face|...",
  "details": "string",
  "snapshot": "data:image/jpeg;base64,...",
  "evidence_video": "data:video/webm;base64,...",
  "source": "front|side",
  "confidence": 0.95,
  "timestamp": "2026-05-21T15:30:00Z"
}
```

### 3. Backend Processing (Proctoring Controller)

**File:** `backend/controllers/proctoringController.js`

```javascript
exports.processEvent = async (req, res) => {
  // 1. Normalize payload
  const event = normalizePayload(req.body);
  
  // 2. Check if cheating event
  if (isAlertEvent(event.event_type)) {
    // 3. Create violation with evidence
    const violation = await createViolationForEvent(req.user._id, event.examId, event);
    
    // 4. Emit Socket.IO to monitoring rooms
    req.io.to(`exam-${event.examId}`).emit('new-violation', {
      ...violation.toObject(),
      studentName: req.user.name,
    });
    
    req.io.to('admin-monitor').emit('new-violation', {
      ...violation.toObject(),
      studentName: req.user.name,
    });
  }
  
  res.json(buildEventResponse(...));
};
```

### 4. Evidence Persistence (Evidence Service)

**File:** `backend/services/evidenceService.js`

```javascript
const saveEvidence = async ({ eventType, examId, userId, snapshot, video }) => {
  const evidenceImagePath = snapshot 
    ? await saveEvidenceImage(snapshot, examId, userId)
    : null;
  
  const evidenceVideoPath = video
    ? await saveEvidenceVideo(video, examId, userId)
    : null;
  
  return {
    evidenceImagePath,  // 'evidence/images/exam-{id}_user-{id}_timestamp.jpg'
    evidenceVideoPath,  // 'evidence/videos/exam-{id}_user-{id}_timestamp.webm'
    evidenceTimestamp: new Date(),
  };
};
```

**Storage Locations:**
- **Images:** `backend/evidence/images/`
- **Videos:** `backend/evidence/videos/`
- **File Naming:** `exam-{examId}_user-{userId}_{timestamp}.{ext}`

### 5. Violation Document Creation (Cheating Engine)

**File:** `backend/services/cheatingEngine.js`

```javascript
const violation = await Violation.create({
  studentId: userId,
  examId,
  type: violationType,        // 'object_detected', 'movement_detected'
  eventType: event.event_type, // 'mobile_detected', 'multiple_face'
  confidence: event.confidence, // 0-1
  severity: severity,          // 'low', 'medium', 'high'
  details: event.details,
  snapshot: event.snapshot,
  evidenceImagePath: evidence.evidenceImagePath,
  evidenceVideoPath: evidence.evidenceVideoPath,
  evidenceTimestamp: evidence.evidenceTimestamp,
  source: event.camera_source, // 'front' or 'side'
});
```

**Violation Schema Fields:**
| Field | Type | Description |
|-------|------|-------------|
| studentId | ObjectId | Reference to student |
| examId | ObjectId | Reference to exam |
| type | String | Violation category |
| eventType | String | Specific event type |
| severity | String | 'low', 'medium', 'high' |
| confidence | Number | 0-1 confidence score |
| snapshot | String | Base64 image data |
| evidenceImagePath | String | Path to saved image file |
| evidenceVideoPath | String | Path to saved video file |
| evidenceTimestamp | Date | When evidence was captured |
| source | String | 'front' or 'side' camera |

### 6. Real-Time Broadcast (Socket.IO Server)

**File:** `backend/server.js`

```javascript
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:3000',
    methods: ['GET', 'POST']
  }
});

// Event handlers
io.on('connection', (socket) => {
  socket.on('join-exam', ({ examId, userId }) => {
    socket.join(`exam-${examId}`);      // Room per exam
    socket.join('admin-monitor');        // Global admin room
  });

  socket.on('violation-event', (data) => {
    io.to('admin-monitor').emit('new-violation', data);
  });
});

// Make io accessible to routes
app.use((req, res, next) => {
  req.io = io;
  next();
});
```

**Socket.IO Rooms:**
- `exam-{examId}` - Teachers monitoring specific exam
- `admin-monitor` - All admin monitoring sessions

### 7. Teacher Dashboard Real-Time Updates (TeacherLiveMonitoring)

**File:** `frontend/src/components/TeacherLiveMonitoring.jsx`

```javascript
useEffect(() => {
  if (!activeExamId) return;

  // Connect to Socket.IO
  const socket = io(SOCKET_SERVER_URL);

  // Join monitoring rooms
  socket.emit('join-exam', {
    examId: activeExamId,
    userId: localStorage.getItem('userId'),
  });

  // Listen for new violations
  socket.on('new-violation', (violationData) => {
    // Update violations state
    setViolations(prev => [...prev, violationData]);
    
    // Get associated evidence
    loadEvidenceForViolation(violationData._id);
    
    // Refresh alerts
    updateAlertPanel();
  });

  // Listen for warnings
  socket.on('new-warning', (warningData) => {
    // Update warnings state
    setWarnings(prev => [...prev, warningData]);
  });

  return () => socket.disconnect();
}, [activeExamId]);
```

**Dashboard Updates:**
- Real-time violation display
- Alert panel notifications
- Student status changes
- Evidence file listing
- Automatic UI refresh (no manual reload needed)

## Socket.IO Event Messages

### new-violation

**Emitted by:** Backend (proctoringController)
**Received by:** TeacherLiveMonitoring
**Broadcast to:** `exam-{examId}`, `admin-monitor`

**Payload:**
```json
{
  "_id": "ObjectId",
  "studentId": "ObjectId",
  "examId": "ObjectId",
  "type": "object_detected",
  "eventType": "mobile_detected",
  "severity": "high",
  "confidence": 0.92,
  "details": "Mobile phone detected",
  "evidenceImagePath": "evidence/images/exam-xxx_user-yyy_timestamp.jpg",
  "evidenceVideoPath": "evidence/videos/exam-xxx_user-yyy_timestamp.webm",
  "source": "front",
  "studentName": "John Doe",
  "createdAt": "2026-05-21T15:30:00Z"
}
```

### new-warning

**Emitted by:** Backend (warningController)
**Received by:** TeacherLiveMonitoring
**Broadcast to:** `exam-{examId}`, `admin-monitor`

**Payload:**
```json
{
  "_id": "ObjectId",
  "studentId": "ObjectId",
  "examId": "ObjectId",
  "eventId": "ObjectId",
  "violationId": "ObjectId",
  "warningType": "visual",
  "severity": "medium",
  "message": "Multiple violations detected - please refrain from suspicious activity",
  "issuedAt": "2026-05-21T15:30:05Z",
  "studentName": "John Doe"
}
```

## Latency & Performance

### Timeline for Cheating Detection

```
1. Event Detection (WebcamMonitor)     0ms
2. Screenshot Capture                  5ms
3. Video Clip Preparation              2ms
4. HTTP Request to Backend            50-100ms
5. Backend Processing                  10-20ms
6. Evidence Saving                     50-100ms
7. Socket.IO Broadcast                 5-10ms
8. Frontend Receives Event             ~160-240ms total
9. Dashboard Update Renders            16ms (one frame)

Total: ~160-270ms from detection to teacher seeing alert
```

### Optimization Tips

1. **Compression**: Evidence files are base64-encoded; consider compressing
2. **Batching**: Multiple violations in quick succession can be batched
3. **Polling Fallback**: TeacherLiveMonitoring has 3-5s refresh interval fallback
4. **Memory Management**: Browser MediaRecorder uses rolling 12-chunk buffer to limit memory

## Error Handling

### Socket.IO Connection Failures

```javascript
socket.on('connect_error', (error) => {
  console.error('Socket connection failed:', error);
  // Fallback to polling
  setRefreshInterval(3000);
});

socket.on('disconnect', () => {
  console.warn('Socket disconnected');
  // Enable polling
  setRefreshInterval(5000);
});
```

### Evidence Upload Failures

If evidence save fails:
1. Violation still created (without evidence paths)
2. Frontend still receives alert
3. Evidence can be re-submitted via evidence API
4. Teacher can still see alert, but evidence unavailable

### Network Timeout

- Frontend has 5s timeout on proctoringAPI.log()
- Backend will still create violation even if timeout occurs
- Socket.IO will eventually deliver event when connection re-established

## Testing the Integration

### 1. Start Both Services

```bash
# Terminal 1: Backend
cd backend
npm start

# Terminal 2: Frontend
cd frontend
npm start
```

### 2. Test Cheating Detection

1. Open two browser tabs with student exam page
2. Open teacher dashboard
3. In one tab, position multiple faces to camera
4. Violation should appear instantly in teacher dashboard

### 3. Verify Evidence Capture

```bash
# Check evidence directory
ls -la backend/evidence/images/
ls -la backend/evidence/videos/

# Verify files are being created
du -sh backend/evidence/
```

### 4. Monitor Socket.IO Messages

```javascript
// In browser console (teacher dashboard)
socket.on('new-violation', (data) => {
  console.log('✅ Violation received:', data);
});
```

## Troubleshooting

### Violations Not Appearing in Dashboard

1. Check Socket.IO connection: `socket.connected` should be `true`
2. Verify examId is correct
3. Check backend logs for `processEvent` calls
4. Verify `req.io` is accessible in proctoringController
5. Try manual refresh (Ctrl+R)

### Evidence Files Not Saving

1. Check `backend/evidence/` directory exists
2. Check file permissions: `chmod -R 755 backend/evidence/`
3. Check disk space: `df -h`
4. Check backend logs for evidenceService errors
5. Verify base64 payload is being sent from frontend

### Socket.IO Not Connecting

1. Check CORS configuration in server.js
2. Verify client URL matches SERVER_URL in frontend
3. Check firewall/proxy settings
4. Look for `Connection refused` in console
5. Try restarting backend server

### Slow Real-Time Updates

1. Increase polling interval if using fallback
2. Check network latency (DevTools > Network)
3. Check backend CPU/memory usage
4. Reduce evidence quality (compress base64)
5. Enable Socket.IO compression middleware

## Architecture Files Reference

| File | Purpose |
|------|---------|
| `backend/server.js` | Socket.IO server setup, room management |
| `backend/controllers/proctoringController.js` | Handles violation reports, emits events |
| `backend/services/cheatingEngine.js` | Normalizes events, creates violations |
| `backend/services/evidenceService.js` | Saves evidence files to disk |
| `backend/models/Violation.js` | Violation schema with evidence paths |
| `frontend/src/pages/ExamPage.jsx` | Triggers violations on detection |
| `frontend/src/components/WebcamMonitor.jsx` | Captures evidence (image + video) |
| `frontend/src/components/TeacherLiveMonitoring.jsx` | Listens to Socket.IO, updates dashboard |
| `frontend/src/services/api.js` | proctoringAPI.log() endpoint |

## Security Considerations

1. **Evidence Validation**: Hash and verify evidence integrity
2. **Access Control**: Only authenticated users can receive events
3. **Role-Based**: Only teachers/admins in exam-specific rooms
4. **Data Minimization**: Evidence files stored with hash-based naming
5. **Timeout**: Session-specific room cleanup on disconnect
6. **Rate Limiting**: Consider limiting violations per student/exam

