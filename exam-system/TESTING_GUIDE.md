# Socket.IO Integration Testing Guide

## Quick Start Verification

### 1. Check Backend Socket.IO Setup

```bash
# Terminal 1: Backend
cd backend
npm start

# Expected output:
# MongoDB connected
# Server running on port 5000
# Secondary camera service started (or warning if Python not available)
```

**Verify Socket.IO is listening:**
```bash
# In another terminal
curl -i http://localhost:5000/socket.io/?transport=websocket
# Should not return 404
```

### 2. Check Frontend Connection

```bash
# Terminal 2: Frontend (should already be running)
# If not:
cd frontend
npm start

# Navigate to: http://localhost:3000/dashboard
# Check browser console for Socket.IO connection logs
```

**Expected Console Messages:**
```
[TeacherLiveMonitoring] Joining exam-{examId}
✅ Socket.IO connected: {socket-id}
```

### 3. Verify Evidence Directory Structure

```bash
# Backend should have created evidence directories
ls -la backend/evidence/

# Expected output:
# total 12
# drwxr-xr-x  images/
# drwxr-xr-x  videos/
```

If missing, create manually:
```bash
cd backend
mkdir -p evidence/images
mkdir -p evidence/videos
chmod -R 755 evidence
```

---

## Full Integration Test

### Step 1: Setup Test Environment

**Open 4 browser tabs:**
1. **Tab A (Student)** - Take exam at `http://localhost:3000/exam/{examId}/train`
2. **Tab B (Teacher)** - Teacher dashboard at `http://localhost:3000/dashboard` (teacher account)
3. **Tab C (Debug)** - Backend logs visible in terminal
4. **Tab D (Monitor)** - Open DevTools on teacher tab for Socket.IO logs

### Step 2: Trigger Cheating Detection

**In Student Tab (Tab A):**

Option A - Multiple Faces Detection:
1. Have two people appear in front of webcam simultaneously
2. System should detect "multiple_face" violation
3. Example: Show 2 faces to camera → Wait for detection

Option B - Mobile Phone Detection:
1. Hold a mobile phone up to the camera
2. System should detect "object_detected" or "mobile_detected"
3. Example: Put phone in frame → Wait for detection

Option C - Tab Switch Detection:
1. Click outside the exam tab/minimize window
2. System should detect "tab_switch" violation
3. Example: Click browser tab → See violation alert

Option D - Fullscreen Exit:
1. Press Escape to exit fullscreen
2. System should detect "fullscreen_exit"
3. Example: Escape key → See violation alert

### Step 3: Monitor Backend Processing

**In Terminal (where backend is running):**

Expected sequence of logs:

```
1. POST /api/proctoring/violation
   {examId, type: "object_detected", eventType: "mobile_detected", ...}

2. ✅ Violation created
   {_id: ObjectId, severity: "high", snapshot: "data:image/jpeg;base64...", ...}

3. 📡 Socket.IO Broadcast
   emit('new-violation') → exam-{examId} room
   emit('new-violation') → admin-monitor room
```

### Step 4: Check Teacher Dashboard Updates

**In Teacher Tab (Tab B):**

Expected real-time updates:

1. **Header Stats Change:**
   - "Suspicious" count increases
   - "Evidence Files" count increases

2. **Alert Panel Updates:**
   - New violation appears at top
   - Violation severity highlighted
   - Timestamp shows exact detection time

3. **Evidence Viewer Updates:**
   - New screenshot appears in evidence list
   - File name and timestamp displayed
   - Download link functional

4. **Event History Updates:**
   - New event entry appears
   - Event type and details shown
   - Timestamp and confidence score visible

**Expected Timeline:**
- Detection: 0ms (in student tab)
- Capture evidence: 5-10ms
- HTTP request: 50-100ms
- Backend processing: 10-20ms
- Socket.IO broadcast: 5-10ms
- **Total latency: ~80-150ms** ✅ Real-time

### Step 5: Verify Evidence Files

**In Terminal (File System Check):**

```bash
# List saved images
ls -lh backend/evidence/images/
# Expected: exam-{id}_user-{id}_*.jpg files appearing

# List saved videos
ls -lh backend/evidence/videos/
# Expected: exam-{id}_user-{id}_*.webm files appearing

# Check file sizes
du -sh backend/evidence/
# Total size should grow with each violation
```

### Step 6: Test Evidence Download

**In Teacher Dashboard:**

1. Click on evidence file in Evidence Viewer
2. Browser should download the file
3. Verify file opens correctly:
   - `.jpg` files open in image viewer
   - `.webm` files play in video player

**Terminal verification:**
```bash
# Check HTTP logs for evidence download
# Should see: GET /api/evidence/{id}/download 200 OK
```

---

## Advanced Testing

### Test Socket.IO Reconnection

**In browser console (Teacher Tab):**

```javascript
// Manually disconnect and reconnect
socket.disconnect();
setTimeout(() => socket.connect(), 2000);

// Should see:
// ❌ Socket.IO disconnected: client namespace disconnect
// ✅ Socket.IO connected: {new-socket-id}
```

### Test Multiple Teachers Monitoring

**Steps:**

1. Open teacher dashboard in 2 separate browsers/tabs
2. Both should join `admin-monitor` room
3. Trigger violation from student tab
4. **Both teacher dashboards should update simultaneously** ✅

**Backend log should show:**
```
io.to('admin-monitor').emit('new-violation', {...})
// Broadcasts to 2 connected sockets
```

### Test Violation Event Stream

**In browser console (any tab):**

```javascript
// Monitor all Socket.IO events
socket.onAny((eventName, ...args) => {
  console.log(`[Socket.IO] Event: ${eventName}`, args);
});

// Trigger violation in student tab
// Should see in console:
// [Socket.IO] Event: new-violation [violationObject]
```

### Test Evidence Integrity

**In browser console:**

```javascript
// Get violation with evidence
const violations = await fetch('/api/violations/exam/{examId}')
  .then(r => r.json());

const violation = violations[0];
console.log('Evidence paths:');
console.log('- Image:', violation.evidenceImagePath);
console.log('- Video:', violation.evidenceVideoPath);

// Verify files exist on disk
```

---

## Debugging Checklist

### Socket.IO Not Connecting

```javascript
// In browser console
socket.connected  // Should be true
socket.id         // Should show socket ID

// Check network tab for Socket.IO handshake
// GET /socket.io/?transport=websocket
// Should return 101 Switching Protocols
```

**Fixes:**
- [ ] Backend Socket.IO server running on port 5000
- [ ] Frontend CORS configured correctly
- [ ] Firewall allowing port 5000
- [ ] Check browser console for connection errors

### Violations Not Appearing

```bash
# Check backend logs for:
# 1. POST request received
# 2. Violation created
# 3. Socket.IO emit called

# Manually test API
curl -X POST http://localhost:5000/api/proctoring/violation \
  -H "Authorization: Bearer {token}" \
  -H "Content-Type: application/json" \
  -d '{
    "examId": "{examId}",
    "type": "object_detected",
    "eventType": "mobile_detected",
    "details": "Test violation",
    "snapshot": "data:image/jpeg;base64,..."
  }'
```

### Evidence Not Saving

```bash
# Check directory permissions
chmod -R 755 backend/evidence/

# Check disk space
df -h /path/to/disk

# Check file creation
touch backend/evidence/images/test.jpg
rm backend/evidence/images/test.jpg

# Check logs for evidenceService errors
grep -i "evidence" backend/logs/*.log
```

### Slow Real-Time Updates

```bash
# Check network latency
# DevTools → Network → Socket.IO message timing

# Reduce payload size
# Compress base64 evidence data
# Use incremental updates instead of full refresh

# Monitor backend CPU
# top -p $(pgrep -f "node server.js")
```

---

## Performance Benchmarks

### Expected Metrics

| Metric | Expected | Warning | Critical |
|--------|----------|---------|----------|
| Socket.IO Connection Time | <500ms | >1000ms | >2000ms |
| Violation Detection to Alert | 50-150ms | >300ms | >500ms |
| Evidence File Save | <200ms | >500ms | >1000ms |
| Dashboard Update Render | <50ms | >100ms | >200ms |
| Concurrent Users (single exam) | 50+ | 100+ | 200+ |

### Memory Usage

```bash
# Monitor backend memory
watch -n 1 'ps aux | grep "node server.js"'

# Expected: 100-200MB for 50 concurrent users
# Warning: >500MB
# Critical: >1GB (likely memory leak)
```

### Network Bandwidth

```bash
# Monitor during active violation stream
# Expected: <500KB/s per exam
# Warning: >1MB/s
# Critical: >5MB/s (likely uncompressed evidence)
```

---

## Production Deployment Checklist

### Before Going Live

- [ ] Socket.IO CORS configured for production domain
- [ ] Evidence directory with write permissions
- [ ] Disk space allocated (100GB+ recommended)
- [ ] SSL/TLS enabled for secure WebSocket (wss://)
- [ ] Socket.IO session persistence (Redis for horizontal scaling)
- [ ] Evidence cleanup job (archive after 30 days)
- [ ] Rate limiting on proctoring API
- [ ] Load balancer with sticky sessions for Socket.IO
- [ ] Monitoring and alerting for connection drops
- [ ] Backup strategy for evidence files

### Environment Variables

```bash
# .env configuration
PORT=5000
MONGODB_URI=mongodb://localhost:27017/examSystem
CLIENT_URL=https://yourdomain.com
NODE_ENV=production

# Optional: Redis for Socket.IO session persistence
REDIS_URL=redis://localhost:6379

# Optional: S3 for evidence storage
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=xxx
AWS_SECRET_ACCESS_KEY=xxx
S3_BUCKET=exam-evidence
```

### Monitoring

```javascript
// backend/server.js additions
const prometheus = require('prom-client');

// Track Socket.IO metrics
const socketConnections = new prometheus.Gauge({
  name: 'socket_io_connections',
  help: 'Number of active Socket.IO connections'
});

io.on('connection', (socket) => {
  socketConnections.inc();
  socket.on('disconnect', () => socketConnections.dec());
});

// Track violations created
const violationsCreated = new prometheus.Counter({
  name: 'violations_created_total',
  help: 'Total violations created',
  labelNames: ['severity']
});
```

---

## Common Issues & Solutions

### Issue: "Something is already running on port 3000"

**Solution:**
```bash
# Kill existing process
lsof -ti:3000 | xargs kill -9

# Or use different port
PORT=3001 npm start
```

### Issue: "MongoDB connection refused"

**Solution:**
```bash
# Start MongoDB
mongod --dbpath /path/to/data

# Or use Docker
docker run -d -p 27017:27017 mongo:latest
```

### Issue: Camera not accessible in exam

**Solution:**
- Ensure HTTPS or localhost (https://yourdomain.com)
- Camera blocked in browser settings
- Grant camera permission when prompted
- Try chrome://settings/content/camera

### Issue: Evidence files showing as 404

**Solution:**
```bash
# Check evidence API endpoint
curl http://localhost:5000/api/evidence/{id}/download

# Check file exists
stat backend/evidence/images/exam-xxx_user-yyy_timestamp.jpg

# Check MIME type
file backend/evidence/images/*.jpg
```

---

## Support & Debugging Resources

### Enable Debug Logging

```bash
# Backend
DEBUG=* npm start

# Frontend (in console)
localStorage.debug = 'socket.io-client:*'
// Reload page to see detailed Socket.IO logs
```

### API Testing Tools

```bash
# Install Postman or use curl
# Test violation endpoint manually
curl -X POST http://localhost:5000/api/proctoring/violation \
  -H "Authorization: Bearer {token}" \
  -H "Content-Type: application/json" \
  -d @violation-payload.json
```

### Log Analysis

```bash
# View backend logs
tail -f backend.log | grep -i "violation\|socket\|evidence"

# Count violations by type
grep "eventType:" backend.log | sed 's/.*eventType: //;s/[",].*//' | sort | uniq -c
```

