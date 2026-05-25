# ExamShield WebRTC Deployment Guide
**Production-Ready Setup for Multi-Device/Network Video Streaming**

---

## 🎯 Overview

This guide covers deploying ExamShield with **production-ready WebRTC video streaming** across multiple devices and networks. The system enables:

- ✅ Real-time video streaming from student browsers to teacher dashboard
- ✅ Cross-device connectivity (different networks, behind NAT/firewalls)
- ✅ Auto-reconnect with exponential backoff
- ✅ Reliable signaling via Socket.IO
- ✅ HTTPS-only deployment (required for getUserMedia)
- ✅ Monitoring dashboards for teachers

---

## 📋 Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     DEPLOYMENT STACK                         │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  Frontend Layer:                                              │
│  ┌──────────────────────────────────────────────────────┐   │
│  │ Vercel (Hosted React Frontend)                       │   │
│  │ - StudentExam: Starts camera, runs MobileWebRTCCapture│   │
│  │ - TeacherDashboard: Receives streams via RTC         │   │
│  │ - HTTPS: Automatic (required for getUserMedia)       │   │
│  └──────────────────────────────────────────────────────┘   │
│                        ↓ HTTPS                                │
│  Backend Layer:                                               │
│  ┌──────────────────────────────────────────────────────┐   │
│  │ Render/Railway (Node.js + Socket.IO)                 │   │
│  │ - WebRTC Signaling: offer/answer/ICE exchange       │   │
│  │ - Room Management: exam-{id}, admin-monitor         │   │
│  │ - Real-time Events: violations, warnings, evidence   │   │
│  │ - MongoDB Integration: Session tracking              │   │
│  │ - HTTPS: Automatic + WSS for Socket.IO              │   │
│  └──────────────────────────────────────────────────────┘   │
│                        ↓ HTTPS + WSS                          │
│  Data Layer:                                                   │
│  ┌──────────────────────────────────────────────────────┐   │
│  │ MongoDB Atlas (Cloud Database)                       │   │
│  │ - Exam data, sessions, violations, evidence          │   │
│  │ - Automatic backups, SSL encryption                  │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                               │
│  ICE/STUN/TURN (NAT Traversal):                             │
│  ├─ Google STUN (Free, public) - Primary                     │
│  └─ Metered.ca TURN (Free tier) - Fallback for NAT/FW       │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

---

## 🚀 Step 1: Frontend Deployment (Vercel)

### 1.1 Prepare Frontend

```bash
cd exam-system/frontend

# Install dependencies
npm install

# Build for production
npm run build
```

### 1.2 Create Vercel Deployment

**Option A: Via Vercel Dashboard**
1. Go to https://vercel.com
2. Sign up/login with GitHub
3. Click "New Project"
4. Select your exam-system repository
5. Configure environment variables (see below)
6. Deploy

**Option B: Via Vercel CLI**
```bash
npm i -g vercel
vercel login
vercel
```

### 1.3 Configure Environment Variables (Vercel)

In Vercel Dashboard → Project Settings → Environment Variables:

```env
REACT_APP_API_URL=https://your-backend.render.com
REACT_APP_SOCKET_URL=https://your-backend.render.com
REACT_APP_TURN_URLS=[]  # Optional: custom TURN servers

# Optional for custom TURN config
REACT_APP_TURN_URLS=[{"urls":["turn:custom-turn.example.com:3478"],"username":"user","credential":"pass"}]
```

### 1.4 Verify Frontend Deployment

```bash
# Test the Vercel deployment URL
curl https://your-project.vercel.app

# Check that Socket.IO connection works
# Open browser console and test WebSocket connection
```

---

## 🔧 Step 2: Backend Deployment (Render or Railway)

### 2.1 Prepare Backend

```bash
cd exam-system/backend

# Install dependencies
npm install

# Create .env file (see below)
cp .env.example .env
```

### 2.2 Configure Backend .env

```env
# Server
PORT=5000
NODE_ENV=production

# Database - MongoDB Atlas
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/exam-system?retryWrites=true&w=majority

# JWT Secret (generate: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
JWT_SECRET=your-super-secret-jwt-key-here-32-bytes-minimum

# Socket.IO Configuration
SOCKET_IO_CORS_ORIGIN=https://your-project.vercel.app
CLIENT_URL=https://your-project.vercel.app

# Optional: Custom TURN Server (for production reliability)
TURN_SERVER_URL=turn:custom-turn.example.com:3478
TURN_USERNAME=your-turn-user
TURN_CREDENTIAL=your-turn-password

# Email notifications (optional)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-specific-password

# File upload
MAX_FILE_SIZE=52428800  # 50MB
UPLOAD_DIR=./evidence
```

### 2.3 Deploy to Render

**Step 1: Create Render Account**
1. Go to https://render.com
2. Sign up with GitHub
3. Create new Web Service

**Step 2: Connect Repository**
1. Select exam-system repository
2. Choose Node.js as Environment
3. Build Command: `npm install && npm run build` (or just `npm install`)
4. Start Command: `node server.js`

**Step 3: Configure Render Settings**
1. Region: Choose closest to your users (e.g., Singapore, US East)
2. Plan: Free tier for testing, Starter+ for production
3. Environment Variables: Add all .env variables from above

**Step 4: Deploy**
```bash
# Push to GitHub - Render will auto-deploy
git add .
git commit -m "Deploy to Render"
git push origin main
```

---

## 📊 Step 3: MongoDB Atlas Setup

### 3.1 Create MongoDB Cluster

1. Go to https://www.mongodb.com/cloud/atlas
2. Sign up/login
3. Create new project: "ExamShield"
4. Create new cluster:
   - Select free tier M0 (for testing) or Shared M2+ (production)
   - Region: Choose same as backend (e.g., ap-southeast-1 for Singapore)
   - Cluster name: "exam-system"

### 3.2 Create Database User

```
Security → Database Access:
  Username: exam-admin
  Password: [Generate strong password]
  Built-in Role: Atlas admin
```

### 3.3 Allow Network Access

```
Security → Network Access:
  Allow access from: 0.0.0.0/0 (or add specific IPs)
  Note: For production, restrict to specific IPs
```

### 3.4 Get Connection String

```
Clusters → Connect:
  Connection Method: Drivers
  Driver: Node.js
  Copy connection string: mongodb+srv://exam-admin:password@cluster.mongodb.net/exam-system?retryWrites=true&w=majority
```

### 3.5 Add to Backend .env

```env
MONGODB_URI=mongodb+srv://exam-admin:YOUR_PASSWORD@cluster.mongodb.net/exam-system?retryWrites=true&w=majority
```

---

## 🌐 Step 4: Custom Domain & HTTPS Setup

### 4.1 Vercel Frontend Domain

**Option A: Vercel Domain (Free)**
```
Vercel Dashboard → Settings → Domains:
  examshield.vercel.app (automatically assigned)
```

**Option B: Custom Domain**
1. Buy domain (e.g., examshield.com from Namecheap, GoDaddy)
2. Add to Vercel:
   ```
   Vercel Dashboard → Settings → Domains → Add
   examshield.com → Update DNS records → Verify
   ```
3. HTTPS: Automatic SSL certificate (Let's Encrypt)

### 4.2 Render Backend Domain

**Option A: Render Subdomain**
```
examshield-backend.onrender.com (automatically assigned)
HTTPS: Automatic
```

**Option B: Custom Domain**
1. Go to Render service settings
2. Add custom domain
3. Update DNS CNAME records
4. HTTPS: Automatic (Let's Encrypt)

### 4.3 Update Frontend Environment

After deploying frontend to custom domain:

```env
# In Vercel:
REACT_APP_API_URL=https://examshield-backend.onrender.com
REACT_APP_SOCKET_URL=https://examshield-backend.onrender.com
```

---

## 🔐 Step 5: WebRTC & Socket.IO Configuration

### 5.1 Backend Socket.IO CORS

In `backend/server.js`:

```javascript
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'https://your-domain.com',
    methods: ['GET', 'POST'],
    credentials: true
  }
});
```

### 5.2 ICE Servers (STUN/TURN)

**Default (Built-in):**
- Google STUN: stun.l.google.com:19302 (free, public)
- Metered.ca TURN: openrelay.metered.ca (free tier, 100 conn/month)

**Production (Recommended):**

Option 1: Self-hosted TURN (coturn)
```bash
# Deploy coturn on separate VPS
# Configuration: /etc/coturn/turnserver.conf
# Generate credentials and add to .env
TURN_SERVER_URL=turn:your-vps.com:3478
TURN_USERNAME=exam-user
TURN_CREDENTIAL=secure-password
```

Option 2: Managed TURN Services
- **Metered.ca**: $0.99-4.99/month per GB
- **Twillio**: Enterprise-grade
- **AWS AppSync**: High reliability

### 5.3 Update Frontend ICE Servers

In `frontend/src/services/webrtcUtils.js`:

```javascript
const productionTurnServers = [
  // Your custom TURN server
  {
    urls: ['turn:your-turn-server.com:3478'],
    username: 'exam-user',
    credential: 'secure-password',
  },
  // Fallback to Metered.ca
  {
    urls: ['turn:openrelay.metered.ca:80'],
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
];
```

---

## 📱 Step 6: Cross-Device Testing

### 6.1 Test Scenario 1: Same Network

```bash
# Device 1 (Teacher):
https://your-domain.com/dashboard
Login as teacher

# Device 2 (Student):
https://your-domain.com/exam/[EXAM_ID]
Start exam with camera

# Expected:
- Student side: "streaming..." → "connected" (green dot)
- Teacher side: "connecting..." → "connected" (video plays)
```

### 6.2 Test Scenario 2: Different Networks

```bash
# Device 1: Home Wi-Fi
https://your-domain.com/dashboard
Login as teacher

# Device 2: Mobile LTE/5G
https://your-domain.com/exam/[EXAM_ID]
Start exam

# Expected: Same as above
# If fails: Check TURN server configuration
```

### 6.3 Debug Connection Issues

```javascript
// Open browser console on student:
[MOBILE-WEBRTC] Initialization streaming...
[MOBILE-WEBRTC] Creating offer...
[MOBILE-WEBRTC] Sending offer to teachers...

// On teacher:
[TEACHER-WEBRTC] Received offer from student...
[TEACHER-WEBRTC] Creating answer...
[TEACHER-WEBRTC] Sending answer to mobile...

// Check Socket.IO in Network tab:
- WSS connections (WebSocket Secure) should be established
- Messages should flow between student & teacher
```

---

## 🔍 Step 7: Monitoring & Troubleshooting

### 7.1 Backend Health Check

```bash
# Check if backend is running
curl https://your-backend.onrender.com/api/health

# Response:
{"status":"OK","timestamp":"2024-05-24T10:30:00Z"}
```

### 7.2 Socket.IO Connection Issues

**Problem: "connecting..." never resolves**

Checklist:
1. ✅ Backend running? → Check Render logs
2. ✅ CORS configured? → Verify REACT_APP_API_URL matches backend
3. ✅ HTTPS? → Both frontend and backend must use HTTPS
4. ✅ Firewall? → Check if WSS port (443) is open
5. ✅ ICE Candidates? → Check browser console for ICE candidate gathering

```javascript
// Enable verbose logging:
// browser console
localStorage.debug = '*';
// Reload page and check console
```

### 7.3 Video Not Displaying

**Problem: "connected" but no video**

Checklist:
1. ✅ Media stream added? → Check student console for "[MOBILE-WEBRTC] Camera access granted"
2. ✅ Tracks received? → Check teacher console for "[TEACHER-WEBRTC] Remote stream received: 1 video track"
3. ✅ Video srcObject? → In browser dev tools, inspect video element
4. ✅ CORS? → Check browser console for CORS errors

### 7.4 Logs & Debugging

**View Backend Logs:**
```bash
# Render Dashboard → Services → Logs
# Search for: [WEBRTC], [SOCKET], [ERROR]

# Local testing:
npm start
# Check console output
```

**View Frontend Logs:**
```bash
# Browser DevTools → Console
# Filter: [MOBILE-WEBRTC], [TEACHER-WEBRTC]
```

---

## 📈 Step 8: Performance Optimization

### 8.1 Video Quality Settings

Default (12 fps, 640x480):
```javascript
// In MobileWebRTCCapture.jsx
const stream = await getMediaStream({
  audio: false,
  video: {
    width: { ideal: 640 },
    height: { ideal: 480 },
    frameRate: { ideal: 12 }
  },
});
```

For high-bandwidth (1080p, 30fps):
```javascript
video: {
  width: { ideal: 1920 },
  height: { ideal: 1080 },
  frameRate: { ideal: 30 }
}
```

### 8.2 Bandwidth Management

- Default: Metered.ca free tier (good for dev)
- Production: Self-hosted TURN or paid service
- Frame rate: 12 fps balances quality & bandwidth
- Resolution: 640x480 suitable for most networks

### 8.3 Scaling Infrastructure

For many concurrent streams:
- Render: Upgrade from free → starter (1GB RAM, auto-scale)
- MongoDB: Upgrade from M0 (1GB) → M2+ (Production)
- TURN: Deploy dedicated TURN cluster with load balancing

---

## 🔒 Step 9: Security Checklist

- ✅ HTTPS/WSS only (no HTTP)
- ✅ JWT token validation
- ✅ MongoDB user with strong password
- ✅ CORS origins restricted to your domain
- ✅ Environment variables never committed to git
- ✅ Rate limiting on endpoints (optional)
- ✅ Input validation on all APIs
- ✅ Regular security audits

---

## 📋 Step 10: Production Checklist

Before going live:

- ✅ Frontend deployed to Vercel with custom domain
- ✅ Backend deployed to Render with custom domain
- ✅ MongoDB Atlas cluster configured with backups
- ✅ HTTPS/WSS working on both frontend and backend
- ✅ WebRTC tested across different networks
- ✅ Error handling & logging configured
- ✅ Monitoring dashboard set up
- ✅ Backup strategy documented
- ✅ Disaster recovery plan
- ✅ Load testing completed

---

## 🆘 Troubleshooting Quick Reference

| Issue | Cause | Solution |
|-------|-------|----------|
| "connecting..." forever | Socket.IO not connected | Check CORS, verify HTTPS, check firewall |
| WebRTC offer not received | Backend missing handlers | Verify server.js has webrtc-offer handler |
| "connection failed" after 5 retries | NAT/Firewall blocking | Add TURN server to ICE config |
| No video on teacher side | Remote stream not attached | Check ontrack handler, video srcObject |
| Video freezes/lag | Bandwidth issue | Reduce resolution/fps or improve TURN |
| Mobile camera permission denied | Browser policy | Check HTTPS, user clicks allow |
| Socket auto-disconnect | Network unstable | Auto-reconnect handles this (5 attempts) |

---

## 📞 Support

For issues or questions:
1. Check browser console logs ([WEBRTC], [SOCKET])
2. Check backend logs (Render/Railway dashboard)
3. Verify all environment variables
4. Test with same-network first, then cross-network
5. Review WebRTC stats (Bitrate, RTT, packet loss)

---

## 📚 References

- WebRTC Best Practices: https://www.html5rocks.com/en/tutorials/webrtc/basics/
- Socket.IO Deployment: https://socket.io/docs/v4/
- MongoDB Atlas: https://docs.atlas.mongodb.com/
- Render Deployment: https://render.com/docs
- Vercel Deployment: https://vercel.com/docs
- TURN Servers: https://github.com/coturn/coturn

---

**Last Updated: May 24, 2026**
