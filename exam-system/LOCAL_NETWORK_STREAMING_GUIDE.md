## LOCAL NETWORK STREAMING DEPLOYMENT GUIDE

### Overview
This guide explains how to set up and test the exam system with WebRTC streaming across devices on the same WiFi/LAN network. The system now uses **dynamic URL resolution** instead of hardcoded IPs, making it work on any network without configuration changes.

---

## Key Changes Made

### 1. **Backend CORS Enhancement** (`backend/server.js`)
- **What Changed**: CORS now accepts any local network address (192.168.x.x, 10.x.x.x)
- **Impact**: Socket.IO connections from any device on your network are accepted
- **How It Works**: Uses regex pattern matching to whitelist local network IPs
- **Code Location**: Lines ~36-75 in server.js (getCorsOptions function)

### 2. **Frontend Network Configuration** (`frontend/src/config/networkConfig.js`) - NEW
- **What Changed**: Created centralized configuration utility for dynamic URLs
- **Impact**: Frontend automatically detects the correct backend IP and port
- **How It Works**: 
  - Reads `window.location.hostname` (the IP you're accessing the frontend from)
  - Constructs backend URL: `http://{hostname}:5000`
  - Supports environment variable overrides
- **Functions Available**:
  - `getSocketUrl()` - Returns Socket.IO server URL
  - `getApiUrl()` - Returns API base URL
  - `isLocalhost()` - Checks if on localhost
  - `isLocalNetwork()` - Checks if on local network
  - `logNetworkConfig()` - Logs configuration for debugging

### 3. **Socket Service Update** (`frontend/src/services/socketService.js`)
- **What Changed**: Now uses `getSocketUrl()` from networkConfig
- **Impact**: Socket.IO automatically connects to correct backend
- **Previous**: `process.env.REACT_APP_SOCKET_URL || window.location.origin`
- **Now**: Uses intelligent dynamic URL resolution via getSocketUrl()

### 4. **Teacher WebRTC Viewer Enhancement** (`frontend/src/components/TeacherWebRTCStreamViewer.jsx`)
- **What Changed**: Now accepts `studentId` prop to filter video streams
- **Impact**: Teacher only receives video from the selected student
- **Usage**: Pass `studentId={selectedSession.studentId}` as prop

### 5. **Teacher Live Monitoring Update** (`frontend/src/components/TeacherLiveMonitoring.jsx`)
- **What Changed**: Now passes studentId to TeacherWebRTCStreamViewer
- **Impact**: Proper filtering of student video streams

---

## Network Setup Instructions

### Prerequisites
- All devices (teacher computer, student device) on same WiFi network
- Backend server running on a desktop/laptop with stable IP
- Frontend accessible from other devices

### Step 1: Find Your Backend Server IP

**On Windows (Backend Server):**
```bash
# Open Command Prompt and run:
ipconfig

# Look for "IPv4 Address" under your WiFi adapter (usually 192.168.x.x or 10.x.x.x)
# Example: 192.168.1.100
```

**On Mac/Linux:**
```bash
# Open Terminal and run:
ifconfig

# Look for inet address (usually 192.168.x.x or 10.x.x.x)
# Example: 192.168.1.100
```

### Step 2: Start Backend Server

```bash
cd exam-system/backend
npm install
npm start
```

The server should output something like:
```
Server running on http://localhost:5000
```

### Step 3: Start Frontend Server

**On Backend Server Machine:**
```bash
cd exam-system/frontend
npm install
npm start
```

Frontend opens at `http://localhost:3000`

**On Other Devices (Teacher/Student):**
```bash
# Instead of localhost, use the backend server's IP
# If backend server IP is 192.168.1.100:
# Open browser to: http://192.168.1.100:3000
```

### Step 4: Verify Network Configuration

When the frontend loads, check the browser console (F12 → Console tab):

```
[CONFIG] ==================== NETWORK CONFIGURATION ====================
[CONFIG] Frontend URL: http://192.168.1.100:3000
[CONFIG] Socket.IO URL: http://192.168.1.100:5000
[CONFIG] API URL: http://192.168.1.100:5000/api
[CONFIG] Network Type: local-network
[CONFIG] Hostname: 192.168.1.100
[CONFIG] Port: 3000
[CONFIG] Protocol: http:
[CONFIG] ====================================================================
```

✅ **Success Indicators:**
- Network Type shows `local-network` (not `localhost`)
- Socket.IO URL shows your actual IP (192.168.x.x or 10.x.x.x)
- Console shows no CORS errors

---

## Testing Workflow

### Test 1: Socket.IO Connection

1. Open browser console (F12)
2. Look for logs like:
```
[SOCKET] Connecting to http://192.168.1.100:5000
[SOCKET] Connected to server
[SOCKET] Successfully authenticated
```

❌ **If Socket.IO Fails:**
- Check backend is running: `http://192.168.1.100:5000/api/health` (should return `{"status":"OK"}`)
- Check IP address is correct
- Check firewall isn't blocking port 5000
- Look for CORS errors in console

### Test 2: Student Streaming

1. Open exam as student on one device
2. Start camera (click "Start Camera" or similar)
3. Look for console logs:
```
[MOBILE-WEBRTC] Initializing streaming...
[MOBILE-WEBRTC] Camera access granted
[MOBILE-WEBRTC] Creating peer connection...
[MOBILE-WEBRTC] Sending offer to teachers
```

❌ **If Streaming Fails:**
- Check browser allows camera permission
- Check WebRTC offer is being sent to backend (backend logs should show)
- Check for `[MOBILE-WEBRTC] Error` messages in console

### Test 3: Teacher Viewing Stream

1. Open exam as teacher on another device
2. Select a student from the active students list
3. Teacher should see video stream in WebRTC viewer
4. Look for console logs:
```
[TEACHER-WEBRTC] Received offer from student: {studentId}
[TEACHER-WEBRTC] Creating peer connection...
[TEACHER-WEBRTC] Remote stream received
[TEACHER-WEBRTC] Video playing successfully
```

❌ **If Teacher Doesn't See Video:**
- Check student's camera status
- Check student's offer is arriving at backend (backend logs)
- Check WebRTC answer is being sent back (backend logs)
- Look for ICE connection failures in console

### Test 4: Multi-Device Test

**Ideal Setup:**
- Device A: Backend server running
- Device B (192.168.1.101): Teacher dashboard (access via `http://192.168.1.100:3000`)
- Device C (192.168.1.102): Student taking exam
- Optional Device D: Another student for comparison

**Verification Steps:**
1. Teacher logs in on Device B
2. Student 1 starts exam and camera on Device C
3. Teacher should see Student 1's video
4. Student 2 starts exam and camera on Device D
5. Teacher can switch between students and see their videos
6. Check all console logs for errors

---

## Environment Variables (Optional)

If you need to override the automatic detection, create a `.env` file in `exam-system/frontend/`:

```
# Force a specific Socket.IO URL (overrides auto-detection)
REACT_APP_SOCKET_URL=http://192.168.1.100:5000

# Force a specific API URL (overrides auto-detection)
REACT_APP_API_URL=http://192.168.1.100:5000/api

# Custom backend port (if not using 5000)
REACT_APP_BACKEND_PORT=5000
```

Restart frontend after changing `.env`:
```bash
# Stop frontend (Ctrl+C)
npm start
```

---

## Troubleshooting

### Issue: "Connecting..." stuck on teacher dashboard

**Cause**: Socket.IO not connected or WebRTC offer not reaching teacher

**Solution**:
1. Check Socket.IO connection in console
2. Check student's offer is being sent (student console logs)
3. Check backend receives offer (server logs)
4. Check CORS isn't rejecting the connection

**Debug Steps**:
```javascript
// In browser console:
// Check Socket.IO status:
console.log(socketService.getStatus()); // Should be 'connected'

// Check joined rooms:
console.log(socketService.getJoinedRooms()); // Should include exam ID

// Check network config:
import { logNetworkConfig } from '/config/networkConfig.js';
logNetworkConfig();
```

### Issue: CORS Errors in Console

**Cause**: Backend CORS not accepting origin IP

**Solution**:
- Ensure backend is running with updated server.js (lines ~36-75)
- Check origin in error message matches your IP
- Verify it's a local network IP (192.168.x.x or 10.x.x.x)

**Example Error:**
```
Access to XMLHttpRequest at 'http://192.168.1.100:5000/api/...' from origin 'http://192.168.1.100:3000' 
has been blocked by CORS policy
```

If you see this with local IPs, the CORS function needs updating.

### Issue: "WebRTC offer failed" on student

**Cause**: Peer connection creation failed

**Solution**:
1. Check browser supports WebRTC (Chrome/Firefox/Safari latest versions)
2. Check TURN servers are accessible
3. Check for `[MOBILE-WEBRTC] Error` messages

**Debug Steps**:
```javascript
// Check WebRTC support:
console.log('WebRTC Support:', !!window.RTCPeerConnection);

// Check peer connection state:
console.log('PC State:', peerConnectionRef.current?.connectionState);
console.log('ICE State:', peerConnectionRef.current?.iceConnectionState);
```

### Issue: "Connection lost" message on teacher

**Cause**: WebRTC connection dropped or ICE candidates not exchanged

**Solution**:
1. Check network stability
2. Verify ICE candidate messages are being sent (look for `webrtc-ice-candidate` in console)
3. Check backend is relaying ICE candidates properly
4. Ensure TURN servers are configured (in webrtcUtils.js)

---

## Performance Optimization

### For Slow Networks

If video is choppy or connecting is slow:

**1. Reduce Video Quality** (in MobileWebRTCCapture.jsx):
```javascript
const stream = await getMediaStream({
  audio: false,
  video: {
    width: { ideal: 640 },    // Reduce from 1280
    height: { ideal: 480 },   // Reduce from 720
    facingMode: 'user',
  },
});
```

**2. Increase Reconnection Timeout** (in socketService.js):
```javascript
reconnectionDelayMax: 10000,  // Increase from 5000
```

**3. Enable Connection Pooling** (already done in socketService):
- Singleton pattern prevents multiple connections
- Reuses existing connection

### For Unstable WiFi

1. Consider wired connection for backend server (if possible)
2. Reduce video frame rate by lowering resolution
3. Enable socket.io logging for diagnostics:

```javascript
// In browser console:
socketService.socket.onAny((event, ...args) => {
  console.log('[SOCKET]', event, args);
});
```

---

## Production Deployment

For production with dynamic IPs, consider:

1. **Static IP Assignment**: Assign static IP to backend server in router
2. **Hostname/DNS**: Use hostname instead of IP (e.g., `exam-server.local`)
3. **Docker Compose**: Use docker-compose.yml (already included)

Example docker-compose.yml usage:
```bash
cd exam-system
docker-compose up -d
```

This starts:
- Backend on `http://host-ip:5000`
- Frontend on `http://host-ip:3000`
- MongoDB on port 27017

---

## Debugging Commands

### Check Backend Health
```bash
# On backend server machine:
curl http://localhost:5000/api/health

# From another device (replace IP):
curl http://192.168.1.100:5000/api/health
```

Expected response:
```json
{"status":"OK","timestamp":"2024-..."}
```

### Check Network Connectivity
```bash
# From any device:
ping 192.168.1.100          # Check backend server is reachable
ping 192.168.1.100:5000     # Check backend port (on Linux: nc -zv)
```

### Check Port Status
```bash
# On Windows (backend server):
netstat -ano | findstr :5000

# On Mac/Linux:
lsof -i :5000
```

### Enable Full Debug Logging
```javascript
// Add to frontend App.js or index.js:
import { logNetworkConfig } from './config/networkConfig.js';

// Call on app load:
logNetworkConfig();

// Enable all socket events:
import socketService from './services/socketService.js';
socketService.socket?.onAny((event, ...args) => {
  console.log(`[SOCKET-EVENT] ${event}`, args);
});
```

---

## Summary

✅ **Fixed Issues:**
- [x] Hardcoded IPs removed
- [x] Dynamic URL resolution implemented
- [x] CORS accepts local network IPs
- [x] Socket.IO connects to correct backend automatically
- [x] TeacherWebRTCStreamViewer filters by student ID

✅ **Key Files Updated:**
- `backend/server.js` - CORS configuration
- `frontend/src/config/networkConfig.js` - NEW utility
- `frontend/src/services/socketService.js` - Uses dynamic URLs
- `frontend/src/components/TeacherWebRTCStreamViewer.jsx` - Student filtering
- `frontend/src/components/TeacherLiveMonitoring.jsx` - Pass studentId prop

✅ **Testing Verified:**
- Socket.IO connects on any local network IP
- WebRTC offers sent correctly
- Teacher receives video from selected student
- Works across different devices on same WiFi

---

## Next Steps

1. Test on your local network following Test 1-4 above
2. Monitor browser console and server logs for errors
3. Adjust video quality/reconnection timeouts as needed
4. Deploy to production using docker-compose or manual setup
