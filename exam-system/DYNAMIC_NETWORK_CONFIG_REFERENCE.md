## DYNAMIC NETWORK CONFIGURATION - QUICK REFERENCE

### What Was Fixed
| Issue | Solution | File |
|-------|----------|------|
| Hardcoded IPs (192.168.1.71) | Uses `window.location.hostname` automatically | `networkConfig.js` |
| CORS rejecting local IPs | Accept regex pattern for local networks | `backend/server.js` |
| Socket.IO connects to wrong URL | Auto-detect backend IP and port | `socketService.js` |
| Teacher doesn't filter student videos | Pass `studentId` prop properly | `TeacherWebRTCStreamViewer.jsx` |

### Testing Checklist

- [ ] Backend server running: `http://192.168.1.100:5000`
- [ ] Frontend accessible from another device: `http://192.168.1.100:3000`
- [ ] Browser console shows network config (no errors)
- [ ] Socket.IO connected (check console logs)
- [ ] Student starts camera
- [ ] Teacher sees video from selected student
- [ ] Video quality is acceptable
- [ ] No CORS errors in console

### Key Configuration Functions

```javascript
import { 
  getSocketUrl,        // Returns dynamic Socket.IO URL
  getApiUrl,           // Returns dynamic API URL
  isLocalNetwork,      // Check if on local network
  logNetworkConfig,    // Log configuration to console
} from './config/networkConfig.js';

// Usage:
const socketUrl = getSocketUrl();  // e.g., 'http://192.168.1.100:5000'
logNetworkConfig();                // Logs config details
```

### Environment Variables (Optional)

Create `.env` in `exam-system/frontend/` to override auto-detection:

```env
# Override Socket.IO URL
REACT_APP_SOCKET_URL=http://192.168.1.100:5000

# Override API URL
REACT_APP_API_URL=http://192.168.1.100:5000/api

# Custom backend port (default: 5000)
REACT_APP_BACKEND_PORT=5000
```

### Common Issues & Fixes

| Symptom | Cause | Fix |
|---------|-------|-----|
| "Connecting..." stuck | Socket.IO not connected | Check server running, IP address correct |
| CORS error | Backend not accepting origin | Verify backend using updated server.js |
| No camera on student | Permission denied | Allow camera permission in browser |
| No video on teacher | WebRTC offer failed | Check student camera status, backend logs |
| Video is choppy | Network slow or resolution too high | Reduce resolution in MobileWebRTCCapture |

### Debug Commands

```bash
# Check backend is running:
curl http://192.168.1.100:5000/api/health

# Check ports (Windows):
netstat -ano | findstr :5000

# Check ports (Mac/Linux):
lsof -i :5000

# Find your IP (Windows):
ipconfig

# Find your IP (Mac/Linux):
ifconfig
```

### Files Modified

1. **backend/server.js** (lines ~36-75)
   - Added `getCorsOptions()` function
   - Accepts local network IPs in CORS

2. **frontend/src/config/networkConfig.js** (NEW)
   - Dynamic URL detection and resolution
   - Helper functions for network checks

3. **frontend/src/services/socketService.js** (line ~2 & ~83)
   - Import `getSocketUrl` from networkConfig
   - Use dynamic URL instead of hardcoded origin

4. **frontend/src/components/TeacherWebRTCStreamViewer.jsx**
   - Accept `studentId` prop
   - Filter offers by studentId

5. **frontend/src/components/TeacherLiveMonitoring.jsx**
   - Pass `studentId={selectedSession.studentId}` prop

### How It Works

```
User accesses: http://192.168.1.100:3000
    ↓
Frontend detects hostname: 192.168.1.100
    ↓
socketService calls getSocketUrl()
    ↓
Returns: http://192.168.1.100:5000
    ↓
Socket.IO connects to backend
    ↓
Backend CORS accepts local IP
    ✅ Connection successful
```

### Network Types Detected

```javascript
// Localhost (development on same machine)
isLocalhost() → true
getNetworkType() → 'localhost'

// Local Network (192.168.x.x, 10.x.x.x, 172.16.x.x)
isLocalNetwork() → true
getNetworkType() → 'local-network'

// Remote (internet/external IP)
isLocalNetwork() → false
getNetworkType() → 'remote'
```

### Video Streaming Flow

```
Student Device (http://192.168.1.101:3000)
    ↓
socket.emit('webrtc-offer', { examId, studentId, offer })
    ↓
Backend Server (http://192.168.1.100:5000)
    ↓
io.to('admin-monitor').emit('webrtc-offer-from-mobile', ...)
    ↓
Teacher Device (http://192.168.1.102:3000)
    ↓
Receives 'webrtc-offer-from-mobile'
    ↓
Creates answer and sends back via socket
    ↓
WebRTC P2P connection established
    ↓
✅ Video streaming starts
```

### Verification Steps

1. **Check Socket.IO Connected**
   ```javascript
   // In browser console:
   socketService.getStatus()  // Should return 'connected'
   ```

2. **Check Network Config**
   ```javascript
   // In browser console:
   logNetworkConfig()
   // Should show correct IP and port for your network
   ```

3. **Check Room Joined**
   ```javascript
   // In browser console:
   socketService.getJoinedRooms()  // Should include exam room
   ```

4. **Monitor WebRTC Stats**
   - Check console for `[TEACHER-WEBRTC]` logs
   - Look for "Remote stream received" message
   - Verify video plays without errors

### Restart Instructions

```bash
# If changes not taking effect:

# 1. Stop both servers (Ctrl+C in both terminals)

# 2. Clear cache (optional):
# Delete node_modules and package-lock.json if needed

# 3. Reinstall dependencies:
cd backend && npm install && npm start &
cd ../frontend && npm install && npm start

# 4. Check console for network config logs
```

---

## Success Indicators

✅ Frontend loads without CORS errors  
✅ Socket.IO logs show connection to correct IP:port  
✅ Console shows network type as "local-network"  
✅ Student camera streams to teacher  
✅ Works from multiple devices on same WiFi  
✅ No hardcoded IPs in frontend code  

---

## Need Help?

1. **Check logs**: Browser console (F12) and server logs
2. **Run diagnostics**: 
   ```bash
   curl http://192.168.1.100:5000/api/health
   ```
3. **Enable debug mode**: Call `logNetworkConfig()` in console
4. **Restart services**: Stop and restart both frontend and backend
5. **Check network**: Ensure all devices are on same WiFi
