# Phone Camera System - Quick Start Guide

## What to Test

### Phase 1: Backend Setup
1. Start backend: `npm start` (backend/)
2. Check routes are registered: `GET http://localhost:5000/api/phone-camera/status/TEST` (should return 404)

### Phase 2: Create Exam Session
1. Go to `http://localhost:3000`
2. Login as student
3. Select an exam
4. Click "Start Exam" button
5. **Expected:** Ready screen → "Start Exam" button

### Phase 3: Generate Session Code
1. Click "Start Exam" button on ready screen
2. **Expected:** Modal appears with:
   - ✓ QR code (300x300 image)
   - ✓ Session code (ABC123 format)
   - ✓ Copy button
   - ✓ Instructions
   - ✓ Direct URL to phone camera page

### Phase 4: Phone Camera Connection
1. On phone or phone simulator, copy URL from modal
2. Navigate to: `http://localhost:3000/phone-camera?code=ABC123` (replace with actual code)
3. **Expected:** PhoneCameraPage loads

### Phase 5: Validate Session Code
1. Page should show: "Validating session code..."
2. **Expected:** Code validated, transitions to "Connecting..."

### Phase 6: Camera Permission
1. Browser requests camera permission (back camera on real phone)
2. Allow permission
3. **Expected:** Camera starts, transitions to "Streaming..."

### Phase 7: Frame Transmission
1. Video should show live camera feed (upside down if phone held normally)
2. Frame counter should increment
3. FPS should show 1-2 fps
4. **Expected:**
   - Video streaming
   - Frames Sent counter incrementing
   - FPS ≈ 2
   - Uptime increasing

### Phase 8: Teacher Dashboard Receives Frames
1. On teacher dashboard (if implemented), check for phone-camera-frame events
2. **Expected:** Real-time phone camera frames visible on dashboard

## Debugging

### If QR Code Doesn't Display
- Check browser console for errors
- Verify `https://api.qrserver.com` is accessible
- Try fallback QR provider in qrCodeGenerator.js

### If Code Validation Fails (401)
- Check code format (should be ABC123)
- Verify code hasn't expired (30 min limit)
- Check failed attempts (5 attempts = lockout)
- Look at backend logs for sessionCodeManager errors

### If Camera Permission Denied
- Check browser permissions for localhost
- On Chrome: Settings → Privacy → Site Settings → Camera → Allow localhost
- On phone: Go to browser settings → App permissions → Camera → Allow

### If Frames Not Sending
- Check network tab in phone dev tools
- Verify `/api/phone-camera/frame` POST is being made
- Check response status (should be 200)
- Look at backend logs for frame reception errors

### If Frames Not Broadcasting to Dashboard
- Check Socket.IO connection in browser console
- Verify exam room join event: `socket.emit('join-exam', {examId, userId, role: 'teacher'})`
- Check for `phone-camera-frame` event listeners on teacher dashboard
- Verify Socket.IO CORS settings in server.js

## Test Cases

### Valid Flow (Happy Path)
```
✓ Start exam → Get session code
✓ Phone loads with code → Code validates
✓ Camera permission granted → Camera starts
✓ Frames transmit at 2fps → Backend receives
✓ Socket broadcasts → Teacher dashboard shows
```

### Code Expiry
```
✓ Wait 30+ minutes after exam starts
✓ Try to validate code again
✓ Should fail with "Invalid or expired session code"
```

### Failed Attempts
```
✓ Try 5 different codes on phone
✓ After 5th failed attempt, code should lockout
✓ Attempting 6th should fail with "Session code revoked"
```

### Close Session
```
✓ Backend calls closePhoneSession()
✓ Session marked inactive
✓ GET status shows isActive: false
✓ Frame transmission should stop/error
```

### Multiple Phones
```
✓ Start 2nd phone with same exam code
✓ Should fail (code tied to single exam session)
✓ Each phone needs unique code per exam session
```

## Expected API Responses

### Validate Code (Success)
```json
{
  "valid": true,
  "sessionId": "mongo_id",
  "examId": "mongo_id",
  "studentId": "mongo_id",
  "code": "ABC123",
  "expiresAt": "2024-01-15T14:30:00Z"
}
```

### Validate Code (Expired)
```json
{
  "message": "Invalid or expired session code"
}
```

### Frame Reception (Success)
```json
{
  "status": "received",
  "frameId": "mongo_id-1234567890",
  "sessionId": "mongo_id"
}
```

## Performance Metrics to Check

- **Frame Rate:** Should show 1-2 fps (expected)
- **FPS Stability:** Should not exceed 3 fps (throttled)
- **Latency:** Each POST should take < 1 second
- **CPU Usage:** Phone should not overheat (frame compression helps)
- **Bandwidth:** ~50-100kb per frame at 60% JPEG quality

## Files to Monitor (Dev Tools)

### Frontend Console
```javascript
// Check if phone camera page logs errors
console.log('PhoneCameraPage status:', status)
console.log('Frame count:', frameCount)
console.log('FPS:', fps)
```

### Backend Logs
```
Phone frame received from {studentId} in exam {examId}
Session validation successful for code: ABC123
Frame emission to exam-{examId} complete
```

## Quick Test Script

```bash
# Terminal 1: Backend
cd backend
npm start

# Terminal 2: Frontend
cd frontend
npm start

# Terminal 3: Test API
# Validate code exists
curl http://localhost:5000/api/phone-camera/status/ABC123

# Check session manager has codes
# Add logging to sessionCodeManager.js and watch console
```

## Next Steps After Testing

1. ✅ All files created and syntactically valid
2. 🧪 Run happy path test (manually or automated)
3. 🔧 Fix any bugs found during testing
4. 📊 Add analytics and monitoring
5. 🚀 Deploy to production
6. 📱 Test on real phones (iOS, Android)
7. 🎯 Performance optimization
8. 🔐 Security audit
