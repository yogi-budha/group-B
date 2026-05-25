# ExamShield AI - Phone Camera System Architecture

## System Overview

The phone camera system enables students to connect a phone as a side camera during exams for 360-degree proctoring without requiring login on the phone. Uses session-code-based authentication (temporary, stateless).

## Component Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                         ExamShield AI                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌──────────────────────┐         ┌──────────────────────┐    │
│  │   EXAM PAGE          │         │  PHONE CAMERA PAGE   │    │
│  │  (Laptop/Desktop)    │         │   (Phone/Tablet)     │    │
│  │                      │         │                      │    │
│  │ • Show Exam          │         │ • Camera Stream      │    │
│  │ • Start Button       │         │ • Frame Capture      │    │
│  │ • Timer              │         │ • Status Display     │    │
│  │ • Questions          │         │ • FPS Counter        │    │
│  │ • Q&A UI             │         │ • Session Code       │    │
│  │ • WebCam             │         │ • Error Handling     │    │
│  └──────┬───────────────┘         └──────┬───────────────┘    │
│         │                                │                      │
│         │ Shows Modal                    │ Validates            │
│         │ with QR Code                   │ Code                 │
│         └──────────┬─────────────────────┘                     │
│                    │                                            │
│                    ▼                                            │
│         ┌──────────────────────────┐                           │
│         │  QR Code + Session Code  │                           │
│         │  • ABC123 (6 char)       │                           │
│         │  • 30 min expiry         │                           │
│         │  • 5 attempt lockout     │                           │
│         └──────────┬───────────────┘                           │
│                    │                                            │
└────────────────────┼────────────────────────────────────────────┘
                     │
                     │ Phone Opens URL
                     │ /phone-camera?code=ABC123
                     │
                     ▼
┌─────────────────────────────────────────────────────────────────┐
│                    FRONTEND SERVICES                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  PhoneCameraPage.jsx                                    │   │
│  │  ────────────────────────────────────────────────────── │   │
│  │  • Extract code from URL params                        │   │
│  │  • POST /validate-code {code} → Get sessionId          │   │
│  │  • Request camera permission (back camera)             │   │
│  │  • getUserMedia() → start video stream                 │   │
│  │  • Capture frames via canvas (500ms interval)          │   │
│  │  • POST /frame {code, frame, dimensions}               │   │
│  │  • Show FPS, frame count, uptime                       │   │
│  │  • Handle errors with retry                            │   │
│  └─────────────────┬───────────────────────────────────────┘   │
│                    │                                            │
│  ┌─────────────────▼───────────────────────────────────────┐   │
│  │  QR Code Generation (qrCodeGenerator.js)               │   │
│  │  ────────────────────────────────────────────────────── │   │
│  │  • generateQRCode(code) → QR image URL                 │   │
│  │  • Uses external QR Server API (no npm deps)           │   │
│  │  • Fallback provider for redundancy                    │   │
│  │  • Copy to clipboard functionality                     │   │
│  │  • Direct URL generation                               │   │
│  └────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │  Phone Camera Modal (PhoneCameraConnectionModal.jsx)   │   │
│  │  ────────────────────────────────────────────────────── │   │
│  │  • Display QR code (300x300)                           │   │
│  │  • Show session code (ABC123)                          │   │
│  │  • Copy button with feedback                           │   │
│  │  • Instructions (4 steps)                              │   │
│  │  • Security info and expiry                            │   │
│  │  • Close button                                        │   │
│  └────────────────────────────────────────────────────────┘   │
│                                                                 │
└───────────────────┬────────────────────────────────────────────┘
                    │
         ┌──────────┴──────────┐
         │ HTTP Requests       │
         │ (No Auth Token)     │
         │                     │
         ▼                     ▼
┌─────────────────────────────────────────────────────────────────┐
│                      BACKEND API                                │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  Phone Camera Routes (/api/phone-camera/*)              │  │
│  │  ──────────────────────────────────────────────────────  │  │
│  │  ✓ POST /validate-code ← {code}                         │  │
│  │  ✓ POST /frame ← {code, frame, timestamp, dims}         │  │
│  │  ✓ POST /close ← {code}                                 │  │
│  │  ✓ GET /status/:code                                    │  │
│  │                                                          │  │
│  │  No authentication required                             │  │
│  │  Session code validation only                           │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  Phone Camera Controller (phoneCameraController.js)      │  │
│  │  ──────────────────────────────────────────────────────  │  │
│  │  • validateSessionCode() → Check code, return session   │  │
│  │  • receivePhoneFrame() → Validate & broadcast via       │  │
│  │    Socket.IO to exam room                               │  │
│  │  • closePhoneSession() → Mark inactive                  │  │
│  │  • getPhoneStreamStatus() → Status for monitoring       │  │
│  │                                                          │  │
│  │  Features:                                              │  │
│  │  • Code validation with expiry check                    │  │
│  │  • Failed attempt tracking                              │  │
│  │  • Socket.IO integration (emit to exam-{id} room)       │  │
│  │  • Error responses (400, 401, 403, 500)                 │  │
│  │  • Automatic cleanup on close                           │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  Session Code Manager (sessionCodeManager.js)           │  │
│  │  ──────────────────────────────────────────────────────  │  │
│  │  • In-memory storage (Map data structure)               │  │
│  │  • generateCode() → "ABC123" (3 letters + 3 numbers)    │  │
│  │  • createSession(id, examId, studentId)                 │  │
│  │    └─ Returns {code, expiresAt: now + 30min, ...}      │  │
│  │  • validateCode(code) → Check expired & active          │  │
│  │  • recordFailedAttempt(code) → Lockout after 5x         │  │
│  │  • closeSession(code) → Mark inactive                   │  │
│  │  • getSession(code) → Full session object               │  │
│  │  • cleanupExpired() → Remove expired (call periodically)│  │
│  │                                                          │  │
│  │  Session Object:                                        │  │
│  │  {                                                      │  │
│  │    code: "ABC123",                                      │  │
│  │    sessionId: "mongo_id",                               │  │
│  │    examId: "mongo_id",                                  │  │
│  │    studentId: "mongo_id",                               │  │
│  │    createdAt: timestamp,                                │  │
│  │    expiresAt: timestamp (createdAt + 30min),            │  │
│  │    isActive: true,                                      │  │
│  │    failedAttempts: 0,                                   │  │
│  │    connectedAt: timestamp or null                       │  │
│  │  }                                                      │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                 │
└───────────────────┬────────────────────────────────────────────┘
                    │
         ┌──────────┴──────────┐
         │ Socket.IO Events    │
         │ Broadcast to Room   │
         │                     │
         ▼                     ▼
┌─────────────────────────────────────────────────────────────────┐
│                    REAL-TIME EVENTS                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Event: "phone-camera-frame"                                  │
│  ────────────────────────────────                              │
│  Emitted To: io.to(`exam-${examId}`)                           │
│  Payload: {                                                    │
│    studentId: "...",                                           │
│    sessionId: "...",                                           │
│    timestamp: 1234567890,                                      │
│    dimensions: {width: 640, height: 480},                      │
│    source: "phone-camera",                                     │
│    metadata: {...}                                             │
│  }                                                              │
│                                                                 │
│  Listeners:                                                    │
│  • Teacher Dashboard (real-time side camera)                   │
│  • AI Detection Engine (violation detection)                   │
│  • Frame Logger (storage/analysis)                             │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

## Data Flow: Exam Start to Frame Streaming

```
1. EXAM START
   └─ Student clicks "Start Exam" on ExamPage
      └─ POST /exam-sessions (create exam session in DB)
         └─ Backend generates session code (ABC123)
            └─ sessionCodeManager.createSession()
               └─ Returns {code: "ABC123", expiresAt: now+30min}
                  └─ Response includes phoneSessionCode
                     └─ ExamPage displays modal with QR code

2. PHONE SCAN
   └─ Student scans QR code on phone
      └─ Browser opens /phone-camera?code=ABC123
         └─ PhoneCameraPage extracts code from URL

3. SESSION VALIDATION
   └─ POST /phone-camera/validate-code {code: "ABC123"}
      └─ Backend looks up code in sessionCodeManager
         └─ Check: not expired? not too many failures?
            └─ If valid → return session info
               └─ If invalid → return 401 + record failure
                  └─ After 5 failures → auto-revoke code

4. CAMERA PERMISSION
   └─ PhoneCameraPage requests camera permission
      └─ Browser prompts user (allow/deny)
         └─ If allowed → getUserMedia() succeeds
            └─ Video element starts showing live camera

5. FRAME CAPTURE
   └─ PhoneCameraPage creates capture loop (500ms)
      └─ Draw video frame to canvas
         └─ Convert canvas to JPEG (60% quality)
            └─ Compress to 320px width (reduces data)
               └─ Package as {code, frame, timestamp, dims}

6. FRAME TRANSMISSION
   └─ POST /phone-camera/frame {code, frame, ...}
      └─ Backend validates code (must be active)
         └─ Check: not expired? session active?
            └─ If valid → acknowledge receipt
               └─ Emit Socket event: "phone-camera-frame"
                  └─ If invalid → return error

7. REAL-TIME BROADCAST
   └─ Socket.IO emits to room: exam-${examId}
      └─ All listeners in that room receive event
         └─ Teacher Dashboard updates side camera view
            └─ AI Detection processes frame for violations
               └─ Student monitor logs frame

8. REPEAT
   └─ PhoneCameraPage continues loop every 500ms
      └─ ~2 frames per second transmitted to backend
         └─ Until exam ends or code expires
```

## Security & Authentication Model

```
Traditional Auth:        Phone Camera Auth:
└─ JWT Token            └─ Session Code
   ├─ Login required    │  ├─ No login needed
   ├─ User persistent   │  ├─ Temporary (30 min)
   ├─ Server state      │  ├─ Stateless (code-only)
   ├─ Complex UX        │  ├─ Simple UX (scan/enter)
   └─ Long-lived        │  └─ Auto-expiry
                        
Phone Device Constraints:
├─ No persistent login → Stateless temp code
├─ Minimal UI required → QR code + camera
├─ Network unreliability → Retry on failure
├─ Multiple devices per student → Each gets unique code
└─ Public device possibility → Code expires + limited access

Security Features:
├─ 6-character code (ABC123 format)
│  └─ ~1.2M combinations (not easily guessable)
├─ 30-minute expiry
│  └─ Code becomes invalid after 30 minutes
├─ 5-attempt lockout
│  └─ After 5 failed validations, code auto-revokes
├─ Per-exam isolation
│  └─ Code tied to specific exam session
├─ Session-only data
│  └─ No persistent storage of phone identity
└─ HTTPS recommended
   └─ Protect frame data in transit
```

## Performance Characteristics

```
Frame Transmission:
├─ Capture Rate: 500ms interval (2 fps)
├─ Compression: JPEG 60% quality + 320px width
├─ Data Size: ~50-100 KB per frame (estimated)
├─ Network: POST every 500ms
└─ Total Bandwidth: ~10-20 KB/sec (excluding overhead)

Processing:
├─ Phone CPU: Low (canvas + JPEG encoding)
├─ Backend CPU: Low (validation + emit)
├─ Memory: 1 frame in memory at a time
└─ Latency: < 1 second (typical)

Scalability:
├─ In-memory storage: Fine for 100-1000 concurrent exams
├─ MongoDB migration: Recommended for 10k+ exams
├─ Single backend: Can handle ~100 phones (2 fps each)
└─ Horizontal scaling: Requires Redis for session sharing
```

## Error Handling

```
Code Validation Errors:
├─ 400 Bad Request: Missing/invalid code format
├─ 401 Unauthorized: Code expired, invalid, or locked
├─ 403 Forbidden: Session closed but code still exists
└─ 500 Server Error: Unexpected (log for debugging)

Network Errors (Phone):
├─ No internet: Retry loop until connected
├─ 5xx server error: Log and retry
├─ Timeout (5s): Retry once
└─ Permission denied: Show fallback UI (no retry)

Expiry Handling:
├─ Code expires at 30 minutes: Return 401 on next request
├─ Session closed manually: Phone gets 403 on next frame
├─ Auto-revoke on 5 failures: Future attempts fail with 401
└─ Graceful degradation: Phone shows error + retry button
```

## Deployment Considerations

```
Development:
├─ In-memory sessions (fine for testing)
├─ Single backend instance
├─ localhost:3000/phone-camera (direct URL)
└─ QR code uses ngrok/tunnel for external access

Staging:
├─ Still in-memory but with monitoring
├─ Load testing with ~50 concurrent phones
├─ Real phones for device testing
└─ HTTPS required (camera permission)

Production:
├─ Migrate to MongoDB (sessions collection with TTL index)
├─ Redis for session sharing (multiple backends)
├─ Rate limiting middleware (prevent abuse)
├─ Monitoring & alerts (frame delivery, errors)
├─ HTTPS only (camera permission mandatory)
└─ Periodic cleanup job (delete expired sessions)
```

## Future Evolution

```
Phase 1 (Done): Session codes + QR
Phase 2 (Next): Database persistence + monitoring
Phase 3: Facial recognition on phone camera
Phase 4: Multi-camera sync (front + side + phone)
Phase 5: Mobile app (iOS/Android native)
Phase 6: Analytics & reporting
Phase 7: Horizontal scaling (multiple servers)
Phase 8: Advanced ML (behavior analysis)
```

## Integration Points

```
✅ Exam Session Creation
   └─ Auto-generates code via sessionCodeManager

✅ Socket.IO Broadcasting
   └─ Frames emitted to exam-${examId} room

✅ Teacher Dashboard
   └─ Receives phone-camera-frame events

✅ Violation Detection
   └─ AI processes phone frames for cheating

✅ Result Storage
   └─ Can log frame metadata in Evidence table

⏳ Database Persistence (TBD)
   └─ Migrate sessions from memory to MongoDB

⏳ Rate Limiting (TBD)
   └─ Add express-rate-limit middleware

⏳ Analytics (TBD)
   └─ Track code generation, validation, errors
```
