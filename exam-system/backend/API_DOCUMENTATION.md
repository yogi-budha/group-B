
# Database Models & API Documentation

## Overview
This document outlines the new database models and their corresponding APIs for the Exam Proctoring System.

---

## 1. Student Model
**Purpose:** Extended student profile with tracking and risk assessment.

### Fields:
- `userId` (ObjectId, ref: User) - Reference to User
- `studentId` (String) - Unique student identifier
- `enrollmentDate` - Enrollment timestamp
- `totalExamsTaken`, `totalViolations`, `averageScore` - Statistics
- `riskLevel` - 'low', 'medium', 'high'
- `flaggedForReview` - Boolean
- `devices` - Array of device tracking info
- `suspiciousActivityCount`, `notes`, `lastActivityAt`

### API Endpoints:
```
POST   /api/students                    - Create new student (admin)
GET    /api/students                    - Get all students (admin, teacher)
GET    /api/students/user/:userId       - Get student by user ID
GET    /api/students/:id                - Get student by ID
GET    /api/students/:id/stats          - Get student statistics
PUT    /api/students/:id                - Update student (admin)
POST   /api/students/:id/device         - Add device to student
DELETE /api/students/:id                - Delete student (admin)
```

---

## 2. Event Model
**Purpose:** Detailed tracking of all proctoring events (violations and normal activity).

### Fields:
- `studentId`, `examId`, `examSessionId` - References
- `eventType` - e.g., 'mobile_detected', 'gaze_away', 'tab_switch'
- `category` - 'detection', 'behavior', 'system', 'proctoring'
- `cameraSource` - 'front', 'side', 'both', 'unknown'
- `confidence` - 0-1 score
- `severity` - 'low', 'medium', 'high'
- `isSuspicious` - Boolean flag
- `metadata` - Additional event details (brightness, face count, etc.)

### API Endpoints:
```
POST   /api/events                       - Log new event
GET    /api/events/exam/:examId          - Get events by exam
GET    /api/events/student/:studentId    - Get events by student
GET    /api/events/suspicious/all        - Get suspicious events
GET    /api/events/stats/all             - Get event statistics
GET    /api/events/:id                   - Get event by ID
PUT    /api/events/:id                   - Update event (admin, teacher)
DELETE /api/events/:id                   - Delete event (admin)
```

---

## 3. Evidence Model
**Purpose:** Track and manage evidence files (screenshots, video clips) linked to violations.

### Fields:
- `studentId`, `examId`, `eventId`, `violationId` - References
- `evidenceType` - 'screenshot', 'video_clip', 'log', 'metadata'
- `fileName`, `filePath`, `fileSize`, `mimeType`
- `duration` - For video clips (milliseconds)
- `cameraSource` - 'front', 'side', 'both', 'unknown'
- `hash` - SHA256 hash for integrity verification
- `isVerified` - Verification status
- `archivedAt`, `deletedAt` - Soft deletion support

### API Endpoints:
```
POST   /api/evidence                     - Create evidence record
GET    /api/evidence/violation/:id       - Get evidence by violation
GET    /api/evidence/exam/:examId        - Get evidence by exam
GET    /api/evidence/student/:studentId  - Get evidence by student
GET    /api/evidence/stats/all           - Get evidence statistics
GET    /api/evidence/:id                 - Get evidence by ID
GET    /api/evidence/:id/download        - Download evidence file
POST   /api/evidence/:id/verify          - Verify evidence (admin)
POST   /api/evidence/:id/archive         - Archive evidence (admin)
POST   /api/evidence/:id/soft-delete     - Soft delete evidence (admin)
DELETE /api/evidence/:id                 - Hard delete evidence (admin)
```

---

## 4. Warning Model
**Purpose:** Track warnings issued to students during exams.

### Fields:
- `studentId`, `examId`, `eventId`, `violationId` - References
- `warningType` - 'verbal', 'visual', 'audio', 'system_alert'
- `message` - Warning message displayed to student
- `severity` - 'low', 'medium', 'high'
- `reason` - Event/violation reason for warning
- `acknowledgedAt`, `acknowledgedBy` - Student acknowledgement
- `actionTaken` - e.g., 'exam_paused', 'recording_enabled'
- `followUpAction`, `isEffective` - Outcome tracking

### API Endpoints:
```
POST   /api/warnings                     - Create warning
GET    /api/warnings/student/:studentId  - Get warnings by student
GET    /api/warnings/exam/:examId        - Get warnings by exam
GET    /api/warnings/stats/all           - Get warning statistics
GET    /api/warnings/:id                 - Get warning by ID
POST   /api/warnings/:id/acknowledge     - Mark as acknowledged
PUT    /api/warnings/:id                 - Update warning outcome
DELETE /api/warnings/:id                 - Delete warning (admin)
```

---

## 5. CameraLog Model
**Purpose:** Monitor camera performance and status during exams.

### Fields:
- `studentId`, `examId`, `examSessionId` - References
- `cameraSource` - 'front', 'side', 'both'
- `logType` - 'frame_capture', 'status_change', 'error', 'initialization'
- `status` - 'active', 'inactive', 'blocked', 'error', 'recovering'
- `frameCount`, `droppedFrames`, `averageFps`
- `brightness` - 0-255
- `quality` - 'excellent', 'good', 'fair', 'poor'
- `resolution` - {width, height}
- `errorMessage`, `details`

### API Endpoints:
```
POST   /api/camera-logs                  - Log camera activity
GET    /api/camera-logs/session/:id      - Get logs by exam session
GET    /api/camera-logs/exam/:examId     - Get logs by exam
GET    /api/camera-logs/student/:id      - Get logs by student
GET    /api/camera-logs/errors/all       - Get error logs
GET    /api/camera-logs/stats/quality    - Get quality statistics
GET    /api/camera-logs/:id              - Get log by ID
PUT    /api/camera-logs/:id              - Update log
DELETE /api/camera-logs/:id              - Delete log (admin)
```

---

## 6. ExamSession Model
**Purpose:** Track active exam sessions with detailed proctoring metrics.

### Fields:
- `studentId`, `examId`, `resultId` - References
- `sessionStatus` - 'pending', 'active', 'paused', 'resumed', 'completed', 'submitted', 'flagged'
- `startTime`, `endTime`, `actualDuration`, `plannedDuration`
- `ipAddress`, `userAgent`, `deviceId`
- `frontCameraActive`, `sideCameraActive`, `fullscreenMode`
- `tabSwitchCount`, `windowMinimizeCount`
- `totalEvents`, `suspiciousEventCount`, `violationCount`, `warningCount`
- `highSeverityViolations` - Count of high-severity violations
- `anomalyScore` - 0-100, higher = more suspicious
- `requiresReview`, `reviewedBy`, `reviewedAt`, `reviewNotes`
- `autoSubmitted`, `submissionReason`

### API Endpoints:
```
POST   /api/exam-sessions                - Create exam session
GET    /api/exam-sessions/student/:id    - Get sessions by student
GET    /api/exam-sessions/exam/:examId   - Get sessions by exam
GET    /api/exam-sessions/pending/reviews - Get pending review sessions
GET    /api/exam-sessions/stats/all      - Get session statistics
GET    /api/exam-sessions/:id            - Get session by ID
PUT    /api/exam-sessions/:id/status     - Update session status
PUT    /api/exam-sessions/:id/violations - Update violation counts
POST   /api/exam-sessions/:id/flag       - Flag for review (admin, teacher)
POST   /api/exam-sessions/:id/review     - Submit review (admin)
DELETE /api/exam-sessions/:id            - Delete session (admin)
```

---

## Model Relationships

```
User (Student Role)
 ├── Student (1:1)
 ├── ExamSession (1:M)
 ├── Event (1:M)
 ├── Evidence (1:M)
 ├── Warning (1:M)
 └── CameraLog (1:M)

Exam
 ├── ExamSession (1:M)
 ├── Event (1:M)
 ├── Evidence (1:M)
 ├── Warning (1:M)
 ├── CameraLog (1:M)
 └── Violation (1:M)

ExamSession
 ├── Event (1:M)
 ├── CameraLog (1:M)
 └── Result (1:1)

Event
 ├── Evidence (1:M)
 ├── Warning (1:M)
 └── Violation (optional, 1:1)

Violation
 └── Evidence (1:M)
```

---

## Query Examples

### Get all suspicious events for an exam:
```bash
GET /api/events/exam/:examId?isSuspicious=true
```

### Get pending review sessions:
```bash
GET /api/exam-sessions/pending/reviews?limit=50&skip=0
```

### Get warning statistics for a student:
```bash
GET /api/warnings/stats/all?studentId=:studentId
```

### Get camera quality stats for an exam session:
```bash
GET /api/camera-logs/stats/quality?examSessionId=:sessionId
```

### Get all high-severity violations for an exam:
```bash
GET /api/events/exam/:examId?isSuspicious=true&severity=high
```

### Get evidence by violation:
```bash
GET /api/evidence/violation/:violationId
```

---

## Authentication & Authorization

All endpoints require authentication. Authorization levels:
- **student** - Can access own data only
- **teacher** - Can view exams they teach and related data
- **admin** - Full access to all endpoints

---

## Notes

1. **Evidence Storage**: Files are stored locally in `backend/evidence/images/` and `backend/evidence/videos/`
2. **Soft Deletion**: Evidence supports soft deletion (marked deleted but not removed)
3. **Real-time Updates**: Warnings and violations emit Socket.IO events for real-time dashboards
4. **Indexing**: Models include database indexes for frequently queried fields
5. **Timestamp Tracking**: Most models track creation, update, and deletion timestamps

