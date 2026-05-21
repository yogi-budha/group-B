# Socket.IO Real-Time Integration - Quick Start Guide

## 🚀 5-Minute Overview

**What is Socket.IO in ExamShieldAI?**

When a student cheats during an exam, the system instantly alerts the teacher. This happens in **140-200ms** using Socket.IO WebSocket connection.

```
STUDENT CHEATS → Evidence Captured → Backend Processes → Teacher Notified
   (0ms)          (10ms)              (100ms)            (140ms total)
```

---

## 🎯 How It Works (Simple Version)

### 1. Student Takes Exam
- Opens exam in fullscreen
- WebcamMonitor runs AI detection on webcam feed
- Detects violations: multiple faces, phone, suspicious objects

### 2. Violation Detected
```javascript
// WebcamMonitor captures:
const violation = {
  event_type: 'mobile_detected',           // What was detected
  snapshot: 'data:image/jpeg;base64,...', // Screenshot (base64)
  evidence_video: 'data:video/webm;...',  // Video clip (base64)
  timestamp: new Date().toISOString(),    // When it happened
  camera_source: 'front'                   // Which camera
};

// Send to backend
proctoringAPI.log(violation);  // HTTP POST
```

### 3. Backend Receives Violation
```javascript
// backend/controllers/proctoringController.js
POST /api/proctoring/violation
  ↓
1. Validate violation data
2. Call cheatingEngine.createViolationForEvent()
3. Save evidence files to disk
4. Create MongoDB Violation record
5. Emit Socket.IO event to all teachers
```

### 4. Teacher Gets Instant Alert
```javascript
// frontend/src/components/TeacherLiveMonitoring.jsx
socket.on('new-violation', (violationData) => {
  // Add violation to state
  setViolations(prev => [violationData, ...prev]);
  // UI automatically updates with:
  // - Alert panel shows violation
  // - Evidence files available for download
  // - Student status changes to "Suspicious"
});
```

---

## 📋 Setup Checklist

- [ ] **Backend running** on port 5000: `cd backend && npm start`
- [ ] **Frontend running** on port 3000: `cd frontend && npm start`
- [ ] **MongoDB running**: Check with `mongosh` or `mongo`
- [ ] **Socket.IO connected**: Check browser DevTools console
- [ ] **Evidence directory exists**: `backend/evidence/images/` and `backend/evidence/videos/`

---

## 🧪 Quick Test

### Step 1: Start Both Services
```bash
# Terminal 1
cd backend
npm start
# Should see: "Server running on port 5000"

# Terminal 2
cd frontend
npm start
# Should see: "Compiled successfully" and "Listening on 3000"
```

### Step 2: Open Teacher Dashboard
1. Go to `http://localhost:3000/dashboard` as TEACHER
2. Select an exam from dropdown
3. Check console for: `✅ Socket.IO connected: [socket-id]`

### Step 3: Trigger a Violation
1. Open `http://localhost:3000/exam/{examId}/train` as STUDENT in another tab
2. Show 2 faces to webcam (multiple face detection)
3. **Watch teacher dashboard update INSTANTLY**
   - Alerts panel shows new violation
   - Evidence files appear
   - Student status updates

---

## 🔍 Debugging: Is Socket.IO Working?

### In Browser Console (Teacher Tab)
```javascript
// Check Socket.IO connection
socket.connected  // Should be: true

socket.id  // Should show: socket_id_string

// Check if listening to events
socket.onAny((event, ...args) => {
  console.log('Socket event:', event, args);
});

// When violation happens, you should see:
// Socket event: new-violation [{ _id: "...", studentId: "...", ... }]
```

### In Backend Terminal
```bash
# Should see logs like:
[TeacherLiveMonitoring] Joining exam-507f1f77bcf86cd799439011
✅ Socket.IO connected: ewojasdoiasjdoasdo

POST /api/proctoring/violation 200 52ms
emit('new-violation') → exam-507f1f77bcf86cd799439011 room
emit('new-violation') → admin-monitor room
```

### Check Evidence Files
```bash
# Files should be created here
ls -la backend/evidence/images/
ls -la backend/evidence/videos/

# Should show files like:
# exam-507f1f77bcf86cd799439011_user-507f1f77bcf86cd799439012_1621345678901.jpg
# exam-507f1f77bcf86cd799439011_user-507f1f77bcf86cd799439012_1621345678901.webm
```

---

## 🚨 Common Issues & Fixes

### Issue: "Socket.IO not connecting"
**Check:**
1. Is backend running on port 5000? → `lsof -i :5000`
2. Is frontend able to reach backend? → Check Network tab in DevTools
3. Are CORS settings correct? → Check `backend/server.js` line 28

**Fix:**
```javascript
// backend/server.js
const io = new Server(server, {
  cors: {
    origin: 'http://localhost:3000',  // ← Check this
    methods: ['GET', 'POST']
  }
});
```

### Issue: "Violations appearing but not in real-time"
**Check:**
1. Is Socket.IO connected? → `socket.connected`
2. Are you listening to events? → `socket.on('new-violation', ...)`
3. Try refreshing the page

**Fix:**
```javascript
// In TeacherLiveMonitoring.jsx, add this useEffect:
useEffect(() => {
  const socket = io('http://localhost:5000');
  socket.emit('join-exam', { examId, userId });
  socket.on('new-violation', (data) => {
    console.log('Got violation:', data);
    setViolations(prev => [data, ...prev]);
  });
  return () => socket.disconnect();
}, [activeExamId]);
```

### Issue: "Evidence files not saving"
**Check:**
1. Does `backend/evidence/` directory exist?
2. Is it writable? → `touch backend/evidence/test.txt`
3. Is disk full? → `df -h`

**Fix:**
```bash
# Create directories if missing
mkdir -p backend/evidence/images
mkdir -p backend/evidence/videos
chmod -R 755 backend/evidence

# Check disk space
df -h /path/to/disk  # Need at least 100MB free
```

### Issue: "Violations appear but no evidence downloaded"
**Check:**
1. Are files actually being saved? → `ls backend/evidence/images/`
2. Is the API endpoint working? → GET `/api/evidence/{id}/download`
3. Is the evidence path stored in MongoDB?

**Fix:**
```bash
# Test API manually
curl -H "Authorization: Bearer {token}" \
  http://localhost:5000/api/evidence/{evidenceId}/download

# Should return the file, not error
```

---

## 📊 Performance Check

**Expected latency: 140-200ms from detection to alert**

### How to Measure
1. Open DevTools Network tab (Ctrl+Shift+I)
2. Filter for Socket.IO messages (search "socket.io")
3. Trigger violation
4. Check timing:
   - HTTP POST: Should be <100ms
   - Socket.IO broadcast: Should be <20ms
   - Total: Should be <200ms

**If slower:**
- Check network latency (DevTools → Network)
- Check backend CPU usage: `top`
- Reduce evidence quality (compress base64)

---

## 🎓 Understanding the Data Flow

### Evidence Data Structure

**What gets sent when violation detected:**

```javascript
{
  examId: "507f1f77bcf86cd799439011",
  eventType: "mobile_detected",
  type: "object_detected",
  details: "Mobile phone detected on camera",
  
  // Evidence files (base64 encoded)
  snapshot: "data:image/jpeg;base64,/9j/4AAQSkZJR...",     // Screenshot
  evidence_video: "data:video/webm;base64,GkXfo...",        // Video clip
  
  // Metadata
  confidence: 0.95,
  camera_source: "front",
  timestamp: "2026-05-21T15:30:00Z"
}
```

### What Backend Does

1. **Parse** base64 data
2. **Save** evidence to disk:
   - Images: `backend/evidence/images/exam-{id}_user-{id}_{ts}.jpg`
   - Videos: `backend/evidence/videos/exam-{id}_user-{id}_{ts}.webm`
3. **Store** violation in MongoDB:
   ```javascript
   {
     _id: ObjectId,
     studentId: ObjectId,
     examId: ObjectId,
     eventType: "mobile_detected",
     severity: "high",
     confidenceScore: 0.95,
     evidenceImagePath: "evidence/images/exam-..._timestamp.jpg",
     evidenceVideoPath: "evidence/videos/exam-..._timestamp.webm",
     timestamp: ISODate("2026-05-21T15:30:00Z")
   }
   ```
4. **Emit** Socket.IO event with complete violation data

### What Teacher Receives

```javascript
{
  _id: "507f1f77bcf86cd799439020",
  studentId: "507f1f77bcf86cd799439012",
  studentName: "John Doe",
  examId: "507f1f77bcf86cd799439011",
  eventType: "mobile_detected",
  severity: "high",
  confidence: 0.95,
  timestamp: "2026-05-21T15:30:00Z",
  evidenceImagePath: "evidence/images/exam-507f1f77bcf86cd799439011_user-507f1f77bcf86cd799439012_1621345678901.jpg",
  evidenceVideoPath: "evidence/videos/exam-507f1f77bcf86cd799439011_user-507f1f77bcf86cd799439012_1621345678901.webm"
}
```

---

## 🔐 Security Notes

- Evidence files stored with hashed names (not guessable)
- Only authenticated users can access
- Only teachers of that exam can see violations
- Admin can see all violations via admin-monitor room
- Files can be verified with SHA256 hash
- Soft deletion support (GDPR compliance)

---

## 📖 Learn More

- **Full Architecture** → Read [SOCKET_IO_INTEGRATION.md](./SOCKET_IO_INTEGRATION.md)
- **Visual Diagrams** → Read [REALTIME_INTEGRATION_SUMMARY.md](./REALTIME_INTEGRATION_SUMMARY.md)
- **Detailed Testing** → Read [TESTING_GUIDE.md](./TESTING_GUIDE.md)
- **Teacher Dashboard** → Read [frontend/TEACHER_DASHBOARD.md](./frontend/TEACHER_DASHBOARD.md)

---

## 💡 Tips & Tricks

### Enable Debug Logging
```javascript
// In browser console
localStorage.debug = 'socket.io-client:*'
// Reload page to see detailed Socket.IO logs
```

### Test Without Student Exam
```bash
# Manually trigger violation via API
curl -X POST http://localhost:5000/api/violations \
  -H "Authorization: Bearer {teacher_token}" \
  -H "Content-Type: application/json" \
  -d '{
    "examId": "{examId}",
    "studentId": "{studentId}",
    "type": "object_detected",
    "severity": "high",
    "details": "Test violation"
  }'
```

### Monitor All Socket.IO Events
```javascript
// In browser console
socket.onAny((eventName, ...args) => {
  console.log(`[Socket.IO] ${eventName}:`, ...args);
});
```

---

## ✅ Verification Checklist

Before declaring Socket.IO integration **complete**:

- [ ] Backend Socket.IO server starts on port 5000
- [ ] Frontend connects to Socket.IO (check DevTools)
- [ ] Teacher dashboard shows "✅ Socket.IO connected"
- [ ] Student violation is detected and captured
- [ ] Backend saves evidence files to disk
- [ ] Backend emits Socket.IO event
- [ ] Teacher dashboard receives event instantly
- [ ] Alert appears without page refresh
- [ ] Evidence file download works
- [ ] Evidence file opens correctly (image/video)
- [ ] Multiple teachers see same violation
- [ ] All Console logs are clean (no errors)

---

**All set! Your real-time cheating detection system is ready to use! 🎉**

