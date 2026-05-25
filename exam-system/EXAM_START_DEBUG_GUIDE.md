# Exam Start Failure - Debug Guide

## Overview
This guide documents the debugging enhancements made to fix the "Failed to start exam session" error in ExamShield AI.

## Expected Flow

```
Start Exam Button Click
    ↓
Step 1: User Session Validation
    ├─ Check localStorage['user']
    ├─ Validate student ID
    └─ Validate user role
    ↓
Step 2: Exam Data Validation  
    ├─ Check exam loaded
    ├─ Validate exam ID
    ├─ Verify questions exist
    └─ Get exam duration
    ↓
Step 3: Webcam Availability Check
    ├─ Test getUserMedia() access
    └─ Grant camera permission
    ↓
Step 4: API Request to Backend
    └─ POST /api/exam-sessions
    ↓
Step 5: Backend Validation
    ├─ Authenticate JWT token
    ├─ Validate request payload
    ├─ Verify student exists in DB
    ├─ Verify exam exists in DB
    ├─ Create exam_sessions document
    └─ Generate phone session code
    ↓
Step 6: Session Storage
    ├─ Store sessionId locally
    ├─ Store phoneSessionCode
    └─ Set startTime reference
    ↓
Step 7: Initialize Monitoring
    ├─ Emit socket event
    └─ Start webcam monitoring
    ↓
Step 8: Enter Fullscreen
    └─ Request fullscreen mode
    ↓
Step 9: Start Exam
    └─ Set phase = 'running'
```

## Debug Logs - Where to Look

### Frontend Console Logs (Browser DevTools → F12 → Console)

**Successful Start:**
```
[EXAM_START] ========== Starting Exam Session ==========
[EXAM_START] Step 1: Validating user session...
[EXAM_START] ✓ User validated. Student ID: <id>
[EXAM_START] Step 2: Validating exam data...
[EXAM_START] ✓ Exam validated: Math Quiz (5 questions)
[EXAM_START] Step 3: Checking webcam availability...
[EXAM_START] ✓ Webcam is accessible
[EXAM_START] Step 4: Creating exam session on backend...
[API_REQUEST] POST /api/exam-sessions
[API_RESPONSE] Status: 201 Created
[EXAM_START] Step 5: Storing session data...
[EXAM_START] ✓ Session created successfully: <sessionId>
[EXAM_START] Step 8: Starting exam (setting phase to running)...
[EXAM_START] ========== Exam Started Successfully ==========
```

**Failed Start:**
```
[EXAM_START] ========== Starting Exam Session ==========
[EXAM_START] Step 1: Validating user session...
[EXAM_START] ❌ <error message>
[EXAM_START] User-facing error: <specific error>
[EXAM_START] ========== Exam Start FAILED ==========
```

### Backend Server Logs (Terminal where Node server runs)

**Successful Session Creation:**
```
[CREATE_EXAM_SESSION] ========== START ==========
[CREATE_EXAM_SESSION] Step 1: Validating required fields...
[CREATE_EXAM_SESSION] ✓ Required fields present
[CREATE_EXAM_SESSION] Step 2: Validating ObjectID format...
[CREATE_EXAM_SESSION] ✓ ObjectID format valid
[CREATE_EXAM_SESSION] Step 3: Verifying student exists...
[CREATE_EXAM_SESSION] ✓ Student verified: John Doe
[CREATE_EXAM_SESSION] Step 4: Verifying exam exists...
[CREATE_EXAM_SESSION] ✓ Exam verified: Math Quiz
[CREATE_EXAM_SESSION] Step 5: Creating exam session in database...
[CREATE_EXAM_SESSION] ✓ Session document created: <sessionId>
[CREATE_EXAM_SESSION] Step 6: Generating phone session code...
[CREATE_EXAM_SESSION] ✓ Phone session code generated
[CREATE_EXAM_SESSION] ✓ SUCCESS: Session creation complete
[CREATE_EXAM_SESSION] Duration: 125ms
[CREATE_EXAM_SESSION] ========== END ==========
```

**Failed Session Creation:**
```
[CREATE_EXAM_SESSION] ========== START ==========
[CREATE_EXAM_SESSION] Step X: ...
[CREATE_EXAM_SESSION] ❌ <validation error>
[CREATE_EXAM_SESSION] ========== EXCEPTION ==========
[CREATE_EXAM_SESSION] Error type: ValidationError
[CREATE_EXAM_SESSION] Error message: <details>
```

## Common Failure Scenarios & Solutions

### 1. Authentication Failed

**Error Message:** 
- "Authentication failed: Your session has expired. Please login again."

**Logs to Look For:**
- `[AUTH_MIDDLEWARE] FAILED: No token provided`
- `[AUTH_MIDDLEWARE] FAILED: User not found`
- `[API_ERROR] Status: 401`

**Solutions:**
- Logout and login again
- Clear browser cache: Ctrl+Shift+Delete
- Check `localStorage.getItem('token')` in console
- Verify JWT token is sent with request

---

### 2. User Session Lost

**Error Message:**
- "Authentication failed: User session lost. Please login again."

**Logs to Look For:**
- `[EXAM_START] Retrieved user from localStorage: NOT FOUND`

**Solutions:**
- Clear localStorage: `localStorage.clear()` in console
- Login again from dashboard
- Check if browser is blocking localStorage (private mode)

---

### 3. Student Account Not Found

**Error Message:**
- "Session creation failed: Student record not found. Please contact support."

**Logs to Look For:**
- `[CREATE_EXAM_SESSION] ❌ VALIDATION FAILED: Student not found`
- `[API_ERROR] Status: 404`

**Solutions:**
- Verify student account exists in admin panel
- Check student account is active (not deactivated)
- Contact administrator to create student account

---

### 4. Exam Not Found

**Error Message:**
- "Session creation failed: Exam not found. Please contact support."

**Logs to Look For:**
- `[CREATE_EXAM_SESSION] ❌ VALIDATION FAILED: Exam not found`
- `[API_ERROR] Status: 404`

**Solutions:**
- Verify exam exists in system (admin → Exams)
- Check exam is published/active
- Try refreshing the page
- Contact administrator

---

### 5. Webcam Unavailable

**Error Message:**
- "Camera unavailable: Could not access webcam. Please grant camera permission and try again."

**Logs to Look For:**
- `[EXAM_START] ⚠ Webcam check failed`
- Camera permission denied in browser

**Solutions:**
1. Check browser camera permission:
   - Click "lock" icon in address bar
   - Find "Camera" permission
   - Change from "Block" to "Allow"
2. Restart browser
3. Try different browser (Chrome recommended)
4. Check system camera permissions (Windows → Privacy → Camera)
5. Restart computer

---

### 6. Network Error

**Error Message:**
- "Network error: Could not reach the server. Please check your internet connection."

**Logs to Look For:**
- `[EXAM_START] Network error - No response from server`
- `[API_ERROR] Status: 0` or request timeout

**Solutions:**
- Check internet connection
- Ping server: `ping 192.168.100.5`
- Check backend server is running
- Check firewall/proxy settings
- Clear browser cache

---

### 7. Server Error

**Error Message:**
- "Server error: Could not create exam session. Please try again later."
- "Server error (500): Please try again."

**Logs to Look For:**
- `[CREATE_EXAM_SESSION] ❌ DATABASE ERROR`
- `[API_ERROR] Status: 500`
- `[CREATE_EXAM_SESSION] ========== EXCEPTION ==========`

**Solutions:**
1. Check backend server logs for detailed error
2. Verify MongoDB connection
3. Check database has exam_sessions collection
4. Restart backend server
5. Check disk space on server

---

### 8. Invalid Exam ID Format

**Error Message:**
- "Session creation failed: Invalid exam ID format"

**Logs to Look For:**
- `[CREATE_EXAM_SESSION] Invalid exam ID format: <value>`

**Solutions:**
- Clear browser cache
- Login again
- Try accessing exam from dashboard again
- Contact support if problem persists

---

## Enhanced Error Messages

The system now returns specific error messages instead of generic ones:

| Scenario | Error Message | Code |
|----------|---------------|------|
| Auth failed | "Authentication failed: ..." | 401 |
| No permission | "Authentication failed: You do not have permission..." | 403 |
| Student not in DB | "Session creation failed: Student record not found" | 404 |
| Exam not in DB | "Session creation failed: Exam not found" | 404 |
| Invalid payload | "Session creation failed: Invalid student ID format" | 400 |
| DB insert error | "Session creation failed: Missing or invalid fields" | 400 |
| Duplicate session | "Session creation failed: Duplicate session" | 400 |
| Server error | "Server error: Could not create exam session" | 500 |
| Network error | "Network error: Could not reach the server" | N/A |
| Camera denied | "Camera unavailable: Could not access webcam" | N/A |

## Testing Checklist

Use this checklist to verify the system works correctly:

### Pre-Exam Setup
- [ ] Student account exists in database
- [ ] Exam exists and is published
- [ ] Questions exist for the exam
- [ ] Student has valid JWT token
- [ ] Backend server is running
- [ ] MongoDB is running and connected
- [ ] Webcam is connected and working

### Start Exam Flow
1. [ ] Login as student
2. [ ] Navigate to dashboard
3. [ ] Click "Take Exam"
4. [ ] Run readiness check (ModeTraining page)
5. [ ] All checks pass (Browser, Camera, Face, Lighting, Microphone)
6. [ ] Click "Start Exam"
7. [ ] Session created successfully
8. [ ] Exam starts and loads questions
9. [ ] Webcam monitoring is active
10. [ ] Timer starts counting down

### Verify Database
```javascript
// In MongoDB console:
db.examsessions.findOne({ studentId: ObjectId("<studentId>") })
```

Expected output:
```javascript
{
  _id: ObjectId("..."),
  studentId: ObjectId("..."),
  examId: ObjectId("..."),
  sessionStatus: "active",
  startTime: ISODate("2025-05-22T..."),
  frontCameraActive: true,
  createdAt: ISODate("...")
}
```

## Log Files to Check

### Frontend
- Browser Developer Tools → Console tab (F12)
- Look for `[EXAM_START]`, `[API_REQUEST]`, `[API_RESPONSE]`, `[API_ERROR]`

### Backend
- Terminal where Node server is running
- Look for `[AUTH_MIDDLEWARE]`, `[CREATE_EXAM_SESSION]`
- Save logs: `node server.js > server.log 2>&1`

### Database
- MongoDB logs: `mongod.log`
- Check connection errors: `db.adminCommand({ getPrevError: 1 })`

## Quick Fix Commands

```bash
# Frontend - Clear browser storage
# Run in browser console (F12):
localStorage.clear()
sessionStorage.clear()

# Backend - Check MongoDB connection
mongosh
db.examsessions.countDocuments()

# Backend - Clear old sessions (development only)
db.examsessions.deleteMany({ createdAt: { $lt: new Date(Date.now() - 86400000) } })
```

## Contact Support

If you still can't fix the issue:
1. Collect all logs (frontend + backend)
2. Screenshot of the error message
3. Student ID and Exam ID
4. Exact steps to reproduce
5. Browser and OS information
6. Contact: admin@exammshield.ai

---

**Last Updated:** May 22, 2025  
**Status:** Active (Debug Enhancements Deployed)
