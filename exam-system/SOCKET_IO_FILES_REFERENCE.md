# Socket.IO Integration - Complete File Reference

## Overview

This document lists all files involved in the real-time Socket.IO integration for cheating detection alerts, evidence capture, and teacher dashboard updates.

---

## 📄 Documentation Files (Created)

### Core Integration Guides

| File | Purpose | Read For |
|------|---------|----------|
| **SOCKET_IO_QUICK_START.md** | 5-minute overview and quick testing | **START HERE** - Quickest way to understand |
| **SOCKET_IO_INTEGRATION.md** | Complete architecture and data flow | Deep technical understanding |
| **REALTIME_INTEGRATION_SUMMARY.md** | Visual system diagrams and timeline | Visual learners, architecture review |
| **TESTING_GUIDE.md** | Step-by-step testing and debugging | Testing the system, troubleshooting |

### Feature Documentation

| File | Purpose |
|------|---------|
| **frontend/TEACHER_DASHBOARD.md** | Live monitoring dashboard features and usage |
| **backend/API_DOCUMENTATION.md** | Complete API endpoint reference |
| **README.md** | Updated with Socket.IO section and documentation links |

---

## 💻 Source Code Files (Modified)

### Backend

#### Server Configuration
- **`backend/server.js`** ⭐ [CRITICAL]
  - Socket.IO server initialization
  - CORS configuration for frontend
  - Room management (`exam-{examId}`, `admin-monitor`)
  - Event listener setup
  - Lines: Socket.IO setup, connection handlers, io accessibility middleware

#### Controllers
- **`backend/controllers/proctoringController.js`** ⭐ [CRITICAL]
  - POST `/api/proctoring/violation` handler
  - Violation event normalization
  - Socket.IO emission to monitoring rooms
  - Lines: `req.io.to('exam-${examId}').emit('new-violation')`

- **`backend/controllers/violationController.js`**
  - Violation CRUD operations
  - Socket.IO emission on violation creation
  - Lines: `req.io.to('admin-monitor').emit('new-violation')`

- **`backend/controllers/warningController.js`**
  - Warning issuance with real-time broadcasting
  - Socket.IO emit for new-warning events
  - Lines: `req.io.to('exam-${examId}').emit('new-warning')`

#### Services
- **`backend/services/cheatingEngine.js`** ⭐ [CRITICAL]
  - `createViolationForEvent()` - Creates violation with evidence
  - `normalizePayload()` - Standardizes incoming events
  - `isAlertEvent()` - Determines if event triggers violation
  - Lines: Evidence service integration, severity mapping

- **`backend/services/evidenceService.js`** ⭐ [CRITICAL]
  - `saveEvidence()` - Saves screenshot and video to disk
  - Base64 decoding and file writing
  - Creates `backend/evidence/images/` and `backend/evidence/videos/` directories
  - Returns evidence paths for storage in MongoDB

#### Models
- **`backend/models/Violation.js`**
  - Added fields: `evidenceImagePath`, `evidenceVideoPath`, `evidenceTimestamp`
  - Schema for violation storage with evidence linking

- **`backend/models/Event.js`**
  - Comprehensive event logging with severity levels
  - Indexes for efficient event querying

- **`backend/models/Evidence.js`**
  - Evidence file metadata storage
  - File path, size, hash, and integrity checking

- **`backend/models/Warning.js`**
  - Warning lifecycle tracking
  - Links to violations and events

#### Routes
- **`backend/routes/proctoring.js`** ⭐ [CRITICAL]
  - POST `/api/proctoring/violation` - Main violation endpoint
  - Middleware for authentication

- **`backend/routes/evidence.js`**
  - Evidence CRUD endpoints
  - Download, verify, archive operations

- **`backend/routes/warnings.js`**
  - Warning management endpoints
  - Real-time warning delivery

### Frontend

#### Pages
- **`frontend/src/pages/ExamPage.jsx`** ⭐ [CRITICAL]
  - `triggerViolation()` - Main violation handler
  - Calls `proctoringAPI.log()` with evidence data
  - Evidence video and snapshot preparation
  - Lines: Violation type mapping, API call, evidence attachment

- **`frontend/src/pages/Dashboard.jsx`**
  - Added "Live Monitoring" and "Student List" navigation items
  - Integrated TeacherLiveMonitoring component
  - Updated teacher sidebar navigation

#### Components
- **`frontend/src/components/WebcamMonitor.jsx`** ⭐ [CRITICAL]
  - `captureEventSnapshot()` - Takes screenshot from webcam
  - `captureEvidenceClip()` - Extracts video from rolling buffer
  - `startMediaRecorder()` - Starts rolling video capture
  - `triggerViolation()` - Prepares evidence payload
  - Lines: Base64 encoding, MediaRecorder setup, blob handling

- **`frontend/src/components/TeacherLiveMonitoring.jsx`** ⭐ [CRITICAL]
  - **NEW** Socket.IO connection and event handling
  - Real-time violation and warning listeners
  - `socket.emit('join-exam', { examId, userId })`
  - `socket.on('new-violation', (data) => { ... })`
  - `socket.on('new-warning', (data) => { ... })`
  - Automatic UI updates on new events
  - Polling fallback when Socket.IO disconnected

- **`frontend/src/components/TeacherStudentList.jsx`** ⭐ [CRITICAL]
  - Student tracking with status indicators
  - Violation count display
  - Filter and sort capabilities

#### Services
- **`frontend/src/services/api.js`** ⭐ [CRITICAL]
  - Added `proctoringAPI.log()` - Send violations with evidence
  - Added `eventAPI` - Event querying
  - Added `evidenceAPI` - Evidence file management
  - Added `warningAPI` - Warning operations
  - Added `examSessionAPI` - Session tracking
  - Added `cameraLogAPI` - Camera health monitoring
  - Added `studentAPI` - Student profile management

---

## 🔄 Data Flow Integration Map

```
STUDENT SIDE                BACKEND                  TEACHER SIDE
─────────────────────────────────────────────────────────────────

WebcamMonitor.jsx ──┐
  - Detect           │
  - Capture image    │
  - Capture video    │
                     │
ExamPage.jsx ───────┼──→ proctoringAPI.log()
  - triggerViolation │      HTTP POST
  - Prepare evidence │      ├─ evidence data
                     │      └─ base64 payloads
                     │
                     ├──→ proctoringController.js
                     │      - Validate event
                     │      - Call cheatingEngine
                     │
                     ├──→ cheatingEngine.js
                     │      - normalizePayload()
                     │      - createViolationForEvent()
                     │
                     ├──→ evidenceService.js
                     │      - Save to disk
                     │      - Return file paths
                     │
                     ├──→ Violation.create()
                     │      - Store in MongoDB
                     │
                     ├──→ Socket.IO Broadcast ──┐
                     │      emit('new-violation') │
                     │      to admin-monitor      │
                     │      to exam-{examId}      │
                     │                            │
                     │                      TeacherLiveMonitoring.jsx
                     │                        - Listen socket.on()
                     │                        - Update violations state
                     │                        - Re-render UI
                     │                        - Show alert panel
                     │                        - Display evidence
                     │                        - Update stats
                     │
                     └──→ Evidence Files
                            backend/evidence/images/{hash}.jpg
                            backend/evidence/videos/{hash}.webm
```

---

## 🔌 Socket.IO Events Reference

### Client → Server

**`join-exam`**
```javascript
socket.emit('join-exam', { examId, userId });
```
Joins monitoring room for specific exam

**`violation-event`** (optional)
```javascript
socket.emit('violation-event', violationData);
```
Can manually trigger violation events

### Server → Client

**`new-violation`**
```javascript
{
  _id, studentId, examId, eventType, severity, confidence,
  evidenceImagePath, evidenceVideoPath, studentName, timestamp
}
```
New cheating violation detected

**`new-warning`**
```javascript
{
  _id, studentId, examId, warningType, message, severity,
  studentName, issuedAt
}
```
Warning issued to student

---

## 🗂️ Directory Structure Changes

```
exam-system/
├── backend/
│   ├── evidence/                          ⭐ NEW
│   │   ├── images/                        (Screenshot storage)
│   │   └── videos/                        (Video clip storage)
│   ├── controllers/
│   │   ├── proctoringController.js        (Modified - Socket.IO emit)
│   │   ├── violationController.js         (Modified - Socket.IO emit)
│   │   ├── warningController.js           (Modified - Socket.IO emit)
│   │   └── ...
│   ├── services/
│   │   ├── cheatingEngine.js              (Modified - Evidence linking)
│   │   ├── evidenceService.js             (Modified - File persistence)
│   │   └── ...
│   ├── models/
│   │   ├── Violation.js                   (Modified - Evidence fields)
│   │   ├── Event.js                       (New)
│   │   ├── Evidence.js                    (New)
│   │   ├── Warning.js                     (New)
│   │   └── ...
│   ├── routes/
│   │   ├── proctoring.js                  (Modified)
│   │   ├── evidence.js                    (New)
│   │   ├── warnings.js                    (New)
│   │   └── ...
│   └── server.js                          (Modified - Socket.IO setup)
│
├── frontend/
│   └── src/
│       ├── pages/
│       │   ├── ExamPage.jsx               (Modified - Evidence capture)
│       │   ├── Dashboard.jsx              (Modified - Added monitoring nav)
│       │   └── ...
│       ├── components/
│       │   ├── WebcamMonitor.jsx          (Modified - Evidence capture)
│       │   ├── TeacherLiveMonitoring.jsx  (New - Socket.IO listener)
│       │   ├── TeacherStudentList.jsx     (New - Student tracking)
│       │   └── ...
│       ├── services/
│       │   └── api.js                     (Modified - New API endpoints)
│       └── ...
│
├── Documentation/
│   ├── README.md                          (Modified - Added Socket.IO section)
│   ├── SOCKET_IO_QUICK_START.md           (New)
│   ├── SOCKET_IO_INTEGRATION.md           (New)
│   ├── REALTIME_INTEGRATION_SUMMARY.md    (New)
│   ├── TESTING_GUIDE.md                   (New)
│   └── ...
```

---

## 🔑 Key Features by Component

### Evidence Capture Pipeline
- **WebcamMonitor.jsx** → Captures image + video
- **ExamPage.jsx** → Prepares base64 payload
- **evidenceService.js** → Saves to disk
- **Violation.js** → Stores file paths in MongoDB

### Real-Time Broadcast Pipeline
- **proctoringController.js** → Validates violation
- **cheatingEngine.js** → Creates violation document
- **server.js** → Emits Socket.IO events
- **TeacherLiveMonitoring.jsx** → Receives and displays

### Fallback Polling
- **TeacherLiveMonitoring.jsx** → If Socket.IO disconnects
- **examSessionAPI.getByExam()** → HTTP polling endpoint
- **Configurable interval** → 1s to 10s refresh

---

## ✅ Integration Verification

All the following should be true for complete integration:

- [ ] **Backend Socket.IO Server Running**
  - File: `backend/server.js` line ~27
  - Check: `new Server(server, { cors: ... })`

- [ ] **Violation Event Handler Configured**
  - File: `backend/server.js` line ~106
  - Check: `io.on('connection', (socket) => { ... })`

- [ ] **Evidence Saved to Disk**
  - Files: `backend/evidenceService.js` and `backend/evidence/` directory
  - Check: Images and videos appear in filesystem

- [ ] **Violations Emitted via Socket.IO**
  - File: `backend/controllers/proctoringController.js` line ~24
  - Check: `req.io.to('exam-${examId}').emit('new-violation')`

- [ ] **Teacher Dashboard Listening**
  - File: `frontend/src/components/TeacherLiveMonitoring.jsx` line ~293
  - Check: `socket.on('new-violation', (data) => { ... })`

- [ ] **API Services Updated**
  - File: `frontend/src/services/api.js` line ~68+
  - Check: Multiple new API objects defined (eventAPI, evidenceAPI, etc.)

- [ ] **Navigation Added**
  - File: `frontend/src/pages/Dashboard.jsx` line ~23
  - Check: teacherNav includes 'live-monitoring' and 'student-list' items

---

## 📊 Statistics

| Category | Count | Status |
|----------|-------|--------|
| **Documentation Files** | 4 + 1 updated | ✅ Complete |
| **Backend Files Modified** | 12 | ✅ Complete |
| **Frontend Files Modified** | 4 | ✅ Complete |
| **New Database Models** | 4 | ✅ Complete |
| **New Components** | 2 | ✅ Complete |
| **New API Endpoints** | 30+ | ✅ Complete |
| **Socket.IO Rooms** | 2 | ✅ Configured |
| **Evidence Storage** | Dual-path (images + videos) | ✅ Complete |

---

## 🚀 Deployment Checklist

Before deploying to production:

- [ ] Verify all file changes are committed
- [ ] Update environment variables:
  - `CLIENT_URL` for CORS
  - `MONGODB_URI` for production database
  - `JWT_SECRET` for token signing
- [ ] Create evidence directories with proper permissions:
  ```bash
  mkdir -p backend/evidence/{images,videos}
  chmod -R 755 backend/evidence
  ```
- [ ] Configure Redis for Socket.IO persistence (if horizontal scaling needed)
- [ ] Set up backup strategy for evidence files
- [ ] Enable SSL/TLS for secure WebSocket (wss://)
- [ ] Configure rate limiting on violation endpoint
- [ ] Set up monitoring for Socket.IO connections

---

## 📞 Support

For issues or questions, refer to:
- **Quick Fixes** → [SOCKET_IO_QUICK_START.md](./SOCKET_IO_QUICK_START.md)
- **Detailed Info** → [SOCKET_IO_INTEGRATION.md](./SOCKET_IO_INTEGRATION.md)
- **Testing** → [TESTING_GUIDE.md](./TESTING_GUIDE.md)

