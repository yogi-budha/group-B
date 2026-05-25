# Environment Configuration Reference
**Production Setup for WebRTC ExamShield**

---

## 🖥️ Backend Environment Variables (.env)

Location: `exam-system/backend/.env`

```env
# ============================================================
# SERVER CONFIGURATION
# ============================================================

# Node environment
NODE_ENV=production

# Server port (Render/Railway assigns this)
PORT=5000

# ============================================================
# DATABASE CONFIGURATION
# ============================================================

# MongoDB Atlas Connection String
# Format: mongodb+srv://username:password@cluster.mongodb.net/database?retryWrites=true&w=majority
# Get from: MongoDB Atlas → Clusters → Connect → Drivers
MONGODB_URI=mongodb+srv://exam-admin:YOUR_PASSWORD@cluster0.mongodb.net/exam-system?retryWrites=true&w=majority

# ============================================================
# AUTHENTICATION
# ============================================================

# JWT Secret (Min 32 characters)
# Generate: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
JWT_SECRET=your-super-secret-key-min-32-chars-long-here-1234567890abcdef

# JWT Expiration
JWT_EXPIRE=7d

# ============================================================
# SOCKET.IO & CORS CONFIGURATION
# ============================================================

# Frontend URL (required for Socket.IO CORS)
CLIENT_URL=https://your-project.vercel.app

# Socket.IO CORS Origin (same as CLIENT_URL)
SOCKET_IO_CORS_ORIGIN=https://your-project.vercel.app

# Socket.IO Transport (WebSocket Secure)
# Default: websocket,polling (polling is fallback)
SOCKET_IO_TRANSPORT=websocket

# ============================================================
# WebRTC TURN SERVER CONFIGURATION
# ============================================================

# Optional: Custom TURN Server (for production)
# Leave blank to use default (Metered.ca free tier)

# TURN Server URL
TURN_SERVER_URL=turn:openrelay.metered.ca:80

# TURN Server Username
TURN_USERNAME=openrelayproject

# TURN Credential (password)
TURN_CREDENTIAL=openrelayproject

# Alternative: Self-hosted TURN
# TURN_SERVER_URL=turn:your-vps.com:3478
# TURN_USERNAME=exam-user
# TURN_CREDENTIAL=secure-password-here

# ============================================================
# FILE UPLOAD CONFIGURATION
# ============================================================

# Maximum file size (bytes) - 50MB
MAX_FILE_SIZE=52428800

# Upload directory
UPLOAD_DIR=./evidence

# ============================================================
# EMAIL CONFIGURATION (Optional)
# ============================================================

# SMTP Server
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587

# Gmail app-specific password (not regular password)
# Generate: https://myaccount.google.com/apppasswords
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-specific-password

# Sender email
SMTP_FROM=ExamShield <your-email@gmail.com>

# ============================================================
# LOGGING & DEBUGGING
# ============================================================

# Log level: error, warn, info, debug, trace
LOG_LEVEL=info

# Enable debug logging
DEBUG=false

# ============================================================
# API RATE LIMITING (Optional)
# ============================================================

# Requests per minute per IP
RATE_LIMIT=100

# ============================================================
# FEATURE FLAGS
# ============================================================

# Enable phone camera WebRTC
ENABLE_PHONE_CAMERA=true

# Enable AI detection
ENABLE_AI_DETECTION=true

# Enable dual stream synchronization
ENABLE_DUAL_STREAM=true
```

---

## 🌐 Frontend Environment Variables

### Development
Location: `exam-system/frontend/.env`

```env
# Backend API URL (localhost for development)
REACT_APP_API_URL=http://localhost:5000

# Socket.IO URL (same as API)
REACT_APP_SOCKET_URL=http://localhost:5000

# App environment
REACT_APP_ENV=development

# Optional: Custom TURN servers (JSON)
REACT_APP_TURN_URLS=[]
```

### Production
Location: `exam-system/frontend/.env.production` (or set in Vercel)

```env
# Backend API URL (production domain)
REACT_APP_API_URL=https://examshield-backend.onrender.com

# Socket.IO URL (production domain)
REACT_APP_SOCKET_URL=https://examshield-backend.onrender.com

# App environment
REACT_APP_ENV=production

# Optional: Custom TURN servers in JSON format
# REACT_APP_TURN_URLS=[{"urls":["turn:custom.com:3478"],"username":"user","credential":"pass"}]
REACT_APP_TURN_URLS=[]
```

---

## 📋 MongoDB Atlas Configuration

### User Credentials
```
Username: exam-admin
Password: [Generate strong, unique password]
Built-in Role: Atlas admin (for initial setup) → readWriteAnyDatabase (production)
```

### Network Access
```
IP Allowlist:
- Development: 0.0.0.0/0 (Allow from anywhere - only for testing!)
- Production: Add specific IPs of Render/Railway servers

How to find Render IP:
1. Go to Render Dashboard
2. Deployment Settings → Outbound IP
3. Add that IP to MongoDB Atlas allowlist
```

### Connection String
```
mongodb+srv://exam-admin:password@cluster0.mongodb.net/exam-system?retryWrites=true&w=majority

❌ WRONG: password has special chars unencoded
✅ RIGHT: URL encode special chars (@ → %40, # → %23, etc.)

Use MongoDB Connection String Tool:
https://docs.mongodb.com/manual/reference/connection-string/
```

---

## 🔑 Generating Secure Secrets

### JWT Secret
```bash
# macOS/Linux
openssl rand -hex 32

# Windows (Node.js)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Output: 7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a
```

### MongoDB Password
Use a password manager to generate (12+ chars, mixed case, numbers, symbols):
```
Example: MySecure@Pass2024!Exam
```

### TURN Server Credentials
For custom TURN, generate with coturn-utils:
```bash
# Generate TURN user
turnadmin -a -u exam-user -r example.com -p exam-password-123
```

---

## 🚀 Deployment Platforms Configuration

### Render (Backend)

**Environment Variables (Set in Render Dashboard)**

1. Go to Dashboard → Services → exam-system-backend
2. Settings → Environment
3. Add all variables from Backend .env section

**Important Variables:**
```env
NODE_ENV=production
MONGODB_URI=mongodb+srv://...
JWT_SECRET=...
CLIENT_URL=https://your-frontend.vercel.app
SOCKET_IO_CORS_ORIGIN=https://your-frontend.vercel.app
```

**Deploy Command:**
```bash
npm install
```

**Start Command:**
```bash
node server.js
```

---

### Vercel (Frontend)

**Environment Variables (Set in Vercel Dashboard)**

1. Go to Project Settings → Environment Variables
2. Add all variables from Frontend .env.production section

**Important Variables:**
```env
REACT_APP_API_URL=https://examshield-backend.onrender.com
REACT_APP_SOCKET_URL=https://examshield-backend.onrender.com
```

**Build Command:**
```bash
npm run build
```

**Build Output Directory:**
```bash
build/
```

---

### MongoDB Atlas Settings

**Network Access Configuration:**

```
Security → Network Access:

For Development:
  IP Allowlist Entry: 0.0.0.0/0 (Allow from anywhere)
  ⚠️ NOTE: Only for development/testing!

For Production:
  IP Allowlist Entry: [Render's Outbound IP]
  
  To find Render IP:
  Render Dashboard → Settings → Outbound IP
  Example: 45.123.45.67/32
```

**Database User:**
```
Security → Database Access:

Username: exam-admin
Password: [Strong password]
Authentication Database: admin
Role: Atlas admin (setup only) → readWriteAnyDatabase (production)
```

---

## ✅ Pre-Deployment Checklist

- [ ] Backend .env file created with all required variables
- [ ] Frontend .env.production created with correct URLs
- [ ] MongoDB Atlas cluster created
- [ ] MongoDB user created with strong password
- [ ] Database user network access configured
- [ ] Render environment variables set
- [ ] Vercel environment variables set
- [ ] JWT_SECRET is 32+ characters
- [ ] CLIENT_URL matches Vercel deployment URL
- [ ] MONGODB_URI has correct username/password (URL encoded)
- [ ] TURN server configured (or using free Metered.ca)
- [ ] SSL/TLS certificates enabled (automatic on both platforms)
- [ ] DNS records updated (if using custom domains)
- [ ] CORS origins correct on backend

---

## 🔍 Verification Commands

### Test Backend Connection
```bash
# Check if backend is running
curl https://your-backend.onrender.com/api/health

# Expected response:
# {"status":"OK","timestamp":"2024-05-24T10:30:00.000Z"}
```

### Test Frontend Build
```bash
# Check if frontend is deployed
curl https://your-frontend.vercel.app

# Should return HTML (not error)
```

### Test MongoDB Connection
```bash
# In backend terminal
NODE_ENV=production node -e "
require('dotenv').config();
const mongoose = require('mongoose');
mongoose.connect(process.env.MONGODB_URI);
mongoose.connection.on('connected', () => {
  console.log('✅ MongoDB connected');
  process.exit(0);
});
mongoose.connection.on('error', (err) => {
  console.error('❌ MongoDB error:', err.message);
  process.exit(1);
});
setTimeout(() => {
  console.error('❌ Connection timeout');
  process.exit(1);
}, 5000);
"
```

### Test Socket.IO Connection
```javascript
// Browser console on any page
const io = require('socket.io-client');
const socket = io('https://your-backend.onrender.com', {
  auth: { token: 'test-token' }
});
socket.on('connect', () => console.log('✅ Socket.IO connected'));
socket.on('error', (err) => console.error('❌ Error:', err));
socket.on('disconnect', () => console.log('⚠️ Disconnected'));
```

---

## 🆘 Troubleshooting Configuration Issues

### "ECONNREFUSED: connection refused"
**Cause:** Backend not running or wrong URL

**Solution:**
1. Check Render logs: `Services → Logs`
2. Verify REACT_APP_API_URL matches backend URL
3. Ensure backend is deployed and healthy

### "CastError: Cast to ObjectId failed"
**Cause:** MongoDB not connected

**Solution:**
1. Check MONGODB_URI format
2. Verify username/password (URL encode special chars)
3. Check MongoDB Atlas network access
4. Verify database name exists

### "CORS error: origin not allowed"
**Cause:** CLIENT_URL doesn't match frontend domain

**Solution:**
1. Check SOCKET_IO_CORS_ORIGIN in backend .env
2. Should match: https://[vercel-domain].vercel.app
3. Redeploy backend after fixing

### "JWT authentication failed"
**Cause:** JWT_SECRET doesn't match or expired token

**Solution:**
1. Ensure JWT_SECRET is same across all instances
2. Clear browser localStorage and login again
3. Check token expiration in JWT_EXPIRE

---

## 📝 Template Files

### .env.example (Backend)
```bash
# Copy template
cp backend/.env.example backend/.env

# Edit with your values
nano backend/.env
```

### .env.production.example (Frontend)
```bash
# Create template
cat > frontend/.env.production << 'EOF'
REACT_APP_API_URL=https://your-backend.onrender.com
REACT_APP_SOCKET_URL=https://your-backend.onrender.com
EOF
```

---

**Last Updated: May 24, 2026**
