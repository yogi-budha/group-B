# Teacher Dashboard Documentation

## Overview
The Teacher Dashboard provides comprehensive real-time monitoring and management tools for exams and student activity during testing sessions.

## Features

### 1. Live Monitoring
**Location:** Dashboard → Live Monitoring

Real-time monitoring of active exam sessions with the following capabilities:

#### Features:
- **Active Exam Selection:** Select from available exams to monitor
- **Student Status Tracking:** View all active students with their current status
- **Real-time Updates:** Socket.IO-powered live updates of violations and events
- **Status Indicators:**
  - 🟢 **Normal** - No violations detected
  - 🟡 **Warning** - Medium severity violations detected
  - 🟠 **Suspicious** - High severity violations detected
  - 🔴 **Eliminated** - Critical violations (auto-submission)

#### Dashboard Metrics:
- Active Students Count
- Total Warnings
- Suspicious Activity Count
- Evidence Files Count

#### Refresh Settings:
- Configurable refresh interval (1s, 3s, 5s, 10s)
- Real-time Socket.IO events
- Automatic UI updates

---

### 2. Student List
**Location:** Dashboard → Student List

Comprehensive student management and monitoring panel.

#### Features:
- **Advanced Search:** Search by student ID or name
- **Status Filtering:** Filter by Normal, Warning, Suspicious, Eliminated
- **Smart Sorting:** Sort by name, violation count, or session duration
- **Quick Status Pills:** One-click filtering by status with counts
- **Detailed Table View:**
  - Student identification and session start time
  - Current status with visual indicators
  - Violation count and color-coded severity
  - Session duration in minutes
  - Direct access to detailed view

#### Summary Statistics:
- Total active students
- Breakdown by status
- Real-time violation metrics

---

### 3. Alert Panel
**Location:** Live Monitoring Dashboard (Right Column)

Real-time alert notification system.

#### Features:
- **Recent Alerts Display:** Shows up to 10 most recent alerts
- **Alert Types:**
  - Violations (with severity level)
  - Warnings (with type and message)
- **Alert Information:**
  - Event/warning type
  - Timestamp
  - Detailed description
  - Severity color-coding
- **Active Count:** Badge showing number of active alerts

#### Status Colors:
- 🟢 Emerald: Normal/Low severity
- 🟡 Amber: Medium severity (Warning)
- 🟠 Orange: High severity (Suspicious)
- 🔴 Red: Critical (Eliminated)

---

### 4. Evidence Viewer
**Location:** Live Monitoring Dashboard (Right Column)

Access and manage captured evidence files.

#### Features:
- **Evidence File Listing:**
  - Screenshot (📸) - Snapshot images from violations
  - Video Clip (🎥) - Short video recordings
- **Evidence Information:**
  - File type and timestamp
  - Direct download link
  - Evidence file metadata
- **Filtering:** Filter by violation ID or exam ID

#### Evidence Types:
- **Screenshots:** JPEG snapshots taken at time of violation
- **Video Clips:** WebM or MP4 clips from rolling MediaRecorder
- **Metadata:** SHA256 hash verification, file size, duration

---

### 5. Event History
**Location:** Live Monitoring Dashboard (Right Column)

Detailed chronological record of all events during exam sessions.

#### Features:
- **Event Logging:** Records all system and detection events
- **Event Types:**
  - Mobile device detection
  - Face detection changes
  - Gaze/head movement
  - Tab switch detection
  - Fullscreen exits
  - Camera status changes
- **Event Details:**
  - Event type/category
  - Exact timestamp
  - Detailed description
- **History Depth:** Last 15 events visible
- **Student Filtering:** View events for specific student

#### Event Categories:
- **Detection Events:** AI model detections (faces, objects, etc.)
- **Behavior Events:** User behavior tracking (tab switches, movements)
- **System Events:** Camera status, fullscreen, connection changes
- **Proctoring Events:** Warnings issued, violations detected

---

## Dashboard Views

### Live Monitoring View
```
┌─────────────────────────────────────────────────────────────┐
│                    LIVE MONITORING                           │
├─────────────────┬──────────────────┬──────────────────────┤
│  Active Students│   Alerts &       │   Evidence &        │
│  • Normal       │   Warnings       │   Event History     │
│  • Warnings     │   • Alert 1      │   • Screenshots     │
│  • Suspicious   │   • Alert 2      │   • Videos          │
│                 │   • Alert 3      │   • Events          │
└─────────────────┴──────────────────┴──────────────────────┘
```

### Student List View
```
┌──────────────────────────────────────────────────┐
│              STUDENT LIST                        │
├──────────────────────────────────────────────────┤
│ [Search Box]  [Status Filter]  [Sort Options]    │
├──────────────────────────────────────────────────┤
│ Status Pills: Normal(5) Warning(2) Suspicious(1) │
├──────────────────────────────────────────────────┤
│ Student  │ Status │ Violations │ Time │ Actions │
├──────────────────────────────────────────────────┤
│ STU001   │ ✓ Norm │      0     │ 45m  │ Details │
│ STU002   │ ⚠ Warn │      2     │ 38m  │ Details │
│ STU003   │ 🚨 Susp │      4     │ 22m  │ Details │
└──────────────────────────────────────────────────┘
```

---

## Status Determination

### Status Calculation Logic:
1. **Normal:** No violations or all low-severity violations
2. **Warning:** At least one medium-severity violation
3. **Suspicious:** At least one high-severity violation
4. **Eliminated:** Auto-submitted due to exceeding max violations

### Severity Levels:
- **Low:** Minor violations (e.g., single face detection)
- **Medium:** Concerning behavior (e.g., tab switches, gaze away)
- **High:** Critical violations (e.g., mobile detected, multiple faces, objects)

---

## Real-Time Features

### Socket.IO Integration
- **Automatic Updates:** Live violation and warning events push to dashboard
- **Rooms:** Admin monitoring room for broadcast alerts
- **Event Emission:** Real-time updates without page refresh
- **Fallback Polling:** Manual refresh every 3-5 seconds as backup

### Data Flow:
```
Student Device
    ↓
AI Detection Events
    ↓
Backend Proctoring API
    ↓
Event & Violation Creation
    ↓
Socket.IO Broadcast
    ↓
Teacher Dashboard (Real-time)
```

---

## API Integration

### Key Endpoints Used:
- `GET /api/exam-sessions/exam/:examId` - Active sessions
- `GET /api/violations/exam/:examId` - Violations
- `GET /api/warnings/exam/:examId` - Warnings issued
- `GET /api/events/exam/:examId` - Event history
- `GET /api/evidence/exam/:examId` - Evidence files

### Socket.IO Events:
- `new-violation` - New violation detected
- `new-warning` - New warning issued
- `join-admin-monitor` - Subscribe to monitoring broadcasts

---

## Best Practices

### Monitoring During Exam:
1. Start with Live Monitoring view to track all students
2. Sort students by violation count to identify at-risk students
3. Use Evidence Viewer to investigate suspicious activities
4. Check Event History for pattern analysis
5. Reference Alert Panel for real-time notifications

### Investigation Workflow:
1. Identify student in Student List
2. View their detailed profile
3. Check associated violations
4. Review captured evidence
5. Review complete event history
6. Flag for manual review if needed

### Evidence Management:
- Screenshots are automatically captured at violation time
- Video clips are 15-second rolling captures
- Evidence is hashed and can be verified for integrity
- Archive old evidence to save storage
- Evidence is linked to specific violations for traceability

---

## Keyboard Shortcuts
- **F5** - Manual refresh dashboard data
- **R** - Switch to results view
- **L** - Open Live Monitoring
- **S** - Open Student List

---

## Troubleshooting

### Real-Time Updates Not Working:
1. Check Socket.IO connection in browser console
2. Verify backend is running on port 5000
3. Try manual refresh (set refresh interval to 1s)
4. Clear browser cache and reload

### Evidence Files Not Loading:
1. Verify evidence directory exists: `backend/evidence/`
2. Check file permissions
3. Verify S3 or cloud storage configuration if using
4. Check browser console for file download errors

### Student Status Not Updating:
1. Verify violations are being created in backend
2. Check Socket.IO room subscriptions
3. Manually refresh dashboard
4. Verify API endpoints are accessible

---

## Performance Notes

- Dashboard optimized for 50+ concurrent students
- Real-time updates using Socket.IO for minimal latency
- Evidence files cached in browser
- Database queries indexed on exam/student/timestamp
- Recommend refreshing every 3-5 seconds for stable performance

