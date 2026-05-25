const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const jwt = require('jsonwebtoken');
const authRoutes = require('./routes/auth');
const examRoutes = require('./routes/exams');
const questionRoutes = require('./routes/questions');
const resultRoutes = require('./routes/results');
const violationRoutes = require('./routes/violations');
const proctoringRoutes = require('./routes/proctoring');
const userRoutes = require('./routes/users');
const studentRoutes = require('./routes/students');
const eventRoutes = require('./routes/events');
const evidenceRoutes = require('./routes/evidence');
const warningRoutes = require('./routes/warnings');
const cameraLogRoutes = require('./routes/camera-logs');
const examSessionRoutes = require('./routes/exam-sessions');
const phoneCameraRoutes = require('./routes/phone-camera');
const debugRoutes = require('./routes/debug');
const debugLogger = require('./middleware/debugLogger');

// DualStreamSynchronizer for merging front/side camera streams
const DualStreamSynchronizer = require('./services/dualStreamSynchronizer');
const dualStreamSync = new DualStreamSynchronizer();

// Socket.IO event handlers
const { registerExamEvents } = require('./socket/examEvents');

const app = express();
const server = http.createServer(app);
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/exam-system';

/**
 * CORS Origin Validator - Accepts local network IPs and configured URLs
 * Allows connections from:
 *   - localhost:3000
 *   - 192.168.x.x:3000 (local network IPs)
 *   - 10.x.x.x:3000 (private network IPs)
 *   - Configured CLIENT_URL environment variable
 */
const getCorsOptions = () => {
  const clientUrl = process.env.CLIENT_URL;
  
  return {
    origin: function (origin, callback) {
      // Allow requests with no origin (mobile apps, Postman, etc)
      if (!origin) {
        console.log('[CORS] Request with no origin (allowed)');
        return callback(null, true);
      }

      // Check if it's a local network address
      const isLocalNetwork = /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.|10\.|172\.1[6-9]\.|172\.2[0-9]\.|172\.3[01]\.)/.test(origin);
      
      // Check if it matches configured CLIENT_URL
      const isConfigured = clientUrl && origin.includes(clientUrl.replace(/^https?:\/\//, ''));
      
      if (isLocalNetwork || isConfigured) {
        console.log('[CORS] Accepted origin:', origin);
        callback(null, true);
      } else {
        console.warn('[CORS] Rejected origin:', origin);
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
    methods: ['GET', 'POST']
  };
};

const io = new Server(server, {
  cors: getCorsOptions()
});

// Middleware
app.use(cors(getCorsOptions()));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

const startPythonSecondaryCameraService = () => {
  const pythonExe = fs.existsSync(path.join(__dirname, '../.venv/Scripts/python.exe'))
    ? path.join(__dirname, '../.venv/Scripts/python.exe')
    : process.env.PYTHON_EXECUTABLE || 'python';
  const scriptPath = path.join(__dirname, 'python', 'secondary_camera_service.py');

  if (!fs.existsSync(scriptPath)) {
    console.warn('Secondary camera Python service script not found:', scriptPath);
    return null;
  }

  try {
    const pyProcess = spawn(pythonExe, [scriptPath], {
      cwd: path.dirname(scriptPath),
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    pyProcess.stdout.on('data', (data) => {
      console.log(`[secondary-camera-service] ${data.toString().trim()}`);
    });
    pyProcess.stderr.on('data', (data) => {
      console.error(`[secondary-camera-service] ${data.toString().trim()}`);
    });
    pyProcess.on('exit', (code, signal) => {
      console.warn(`Secondary camera service exited with code=${code} signal=${signal}`);
    });

    process.on('exit', () => pyProcess.kill());
    process.on('SIGINT', () => {
      pyProcess.kill();
      process.exit();
    });

    return pyProcess;
  } catch (error) {
    console.warn('Unable to start secondary camera Python service', error.message);
    return null;
  }
};

const secondaryCameraServiceProcess =
  process.env.ENABLE_SECONDARY_CAMERA_SERVICE === 'true'
    ? startPythonSecondaryCameraService()
    : null;

if (!secondaryCameraServiceProcess) {
  console.log('[SERVER] Secondary camera Python service disabled. Set ENABLE_SECONDARY_CAMERA_SERVICE=true to enable it.');
}

// Make io accessible to routes
app.use((req, res, next) => {
  req.io = io;
  req.dualStreamSync = dualStreamSync;
  next();
});

// Routes
app.use('/api/auth', authRoutes);


// Main routes
app.use('/api/exams', debugLogger, examRoutes);
app.use('/api/questions', questionRoutes);
app.use('/api/results', resultRoutes);
app.use('/api/violations', violationRoutes);
app.use('/api/proctoring', debugLogger, proctoringRoutes);
app.use('/api/users', userRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/events', debugLogger, eventRoutes);
app.use('/api/evidence', debugLogger, evidenceRoutes);
app.use('/api/warnings', warningRoutes);
app.use('/api/camera-logs', cameraLogRoutes);
app.use('/api/exam-sessions', examSessionRoutes);
app.use('/api/phone-camera', phoneCameraRoutes);
app.use('/api/debug', debugRoutes);

app.get('/api/health', (req, res) => res.json({ status: 'OK', timestamp: new Date() }));

// Socket authentication based on JWT handshake token
io.use((socket, next) => {
  const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.replace('Bearer ', '');
  if (!token) {
    console.warn('[SOCKET_AUTH] Missing token on handshake');
    return next(new Error('Authentication error'));
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret');
    socket.user = {
      id: decoded.id || decoded._id || null,
      role: decoded.role || 'student',
    };
    return next();
  } catch (error) {
    console.error('[SOCKET_AUTH] Token verification failed:', error.message);
    return next(new Error('Authentication error'));
  }
});

/**
 * ==================================================================================
 * SOCKET.IO EVENT HANDLERS - Real-time Communication
 * ==================================================================================
 * 
 * Purpose:
 *   - Handle real-time events from connected clients (students/teachers)
 *   - Broadcast events to appropriate rooms (exam-specific, admin, user-specific)
 *   - Manage room membership and client lifecycle
 *   - Sync exam state changes instantly
 *   - Handle connection/disconnection gracefully
 * 
 * Room Architecture:
 *   - exam-{examId}: All participants (students + teachers) in a specific exam
 *   - user-{userId}: Personal messages to a specific user
 *   - admin-monitor: All teachers/admins monitoring exams
 *   - session-{sessionId}: Specific exam session (optional, for session-level events)
 * 
 * Event Flow Example (student submits exam):
 *   1. Student frontend: socket.emit('exam-submitted', { studentId, examId, ... })
 *   2. Server receives in socket.on('exam-submitted', ...)
 *   3. Server broadcasts to exam room: io.to('exam-123').emit('student-submitted', ...)
 *   4. All teachers in that exam receive instant update
 *   5. Teacher dashboard re-renders with updated student status
 * 
 * ==================================================================================
 */

io.on('connection', (socket) => {
  const socketId = socket.id;
  const authUser = socket.user || { id: null, role: 'guest' };
  console.log(`[SOCKET] Client connected: ${socketId} user=${authUser.id}`);

  // Register modular event handlers
  registerExamEvents(io, socket);

  // ===== ROOM MANAGEMENT =====

  /**
   * join-room - Generic room joining handler
   * Allows clients to join specific Socket.IO rooms
   * Rooms: exam-{examId}, user-{userId}, session-{sessionId}, admin-monitor
   */
  socket.on('join-room', ({ room }) => {
    if (!room) {
      console.warn(`[SOCKET] Invalid room join request`);
      return;
    }

    socket.join(room);
    console.log(`[SOCKET] ${socketId} joined room: ${room}`);

    // Broadcast to room that a new user connected
    io.to(room).emit('user-joined-room', {
      roomName: room,
      socketId,
      user: authUser,
      timestamp: new Date().toISOString(),
    });
  });

  /**
   * leave-room - Generic room leaving handler
   * Allows clients to leave specific Socket.IO rooms
   */
  socket.on('leave-room', ({ room }) => {
    if (!room) {
      console.warn(`[SOCKET] Invalid room leave request`);
      return;
    }

    socket.leave(room);
    console.log(`[SOCKET] ${socketId} left room: ${room}`);

    // Broadcast to room that user disconnected
    io.to(room).emit('user-left-room', {
      roomName: room,
      socketId,
      user: authUser,
      timestamp: new Date().toISOString(),
    });
  });

  // ===== EXAM SESSION STATE EVENTS =====

  /**
   * exam-started - Broadcast when exam begins
   * Teachers emit this to notify all participants that exam is active
   * Broadcasts to: exam room, user rooms, admin room
   */
  socket.on('exam-started', (data) => {
    const { examId, studentId, sessionId, timestamp } = data;

    if (!examId) {
      console.warn(`[SOCKET] Invalid exam-started: missing examId`);
      return;
    }

    const eventData = {
      examId,
      sessionId,
      studentId,
      timestamp: timestamp || new Date().toISOString(),
      event: 'exam_started',
      socketId,
    };

    // ✅ Broadcast to all participants in exam
    io.to(`exam-${examId}`).emit('exam-started', eventData);

    // ✅ Send specific ack to student
    if (studentId) {
      io.to(`user-${studentId}`).emit('exam-started-ack', {
        sessionId,
        status: 'started',
        timestamp: eventData.timestamp,
      });
    }

    // ✅ Notify admin monitoring dashboard
    io.to('admin-monitor').emit('exam-event', eventData);

    console.log(`[SOCKET] Exam started: exam=${examId}, student=${studentId}, session=${sessionId}`);
  });

  /**
   * exam-paused - Broadcast when exam is paused
   * Teachers can pause to prevent cheating during interruption
   */
  socket.on('exam-paused', (data) => {
    const { examId, reason, timestamp } = data;

    if (!examId) {
      console.warn(`[SOCKET] Invalid exam-paused: missing examId`);
      return;
    }

    const eventData = {
      examId,
      reason: reason || 'Teacher paused exam',
      timestamp: timestamp || new Date().toISOString(),
      event: 'exam_paused',
      socketId,
    };

    // ✅ Broadcast to exam room
    io.to(`exam-${examId}`).emit('exam-paused', eventData);

    // ✅ Notify admin dashboard
    io.to('admin-monitor').emit('exam-event', eventData);

    console.log(`[SOCKET] Exam paused: exam=${examId}, reason=${reason}`);
  });

  /**
   * exam-resumed - Broadcast when exam resumes after pause
   */
  socket.on('exam-resumed', (data) => {
    const { examId, timestamp } = data;

    if (!examId) {
      console.warn(`[SOCKET] Invalid exam-resumed: missing examId`);
      return;
    }

    const eventData = {
      examId,
      timestamp: timestamp || new Date().toISOString(),
      event: 'exam_resumed',
      socketId,
    };

    // ✅ Broadcast to exam room
    io.to(`exam-${examId}`).emit('exam-resumed', eventData);

    // ✅ Notify admin dashboard
    io.to('admin-monitor').emit('exam-event', eventData);

    console.log(`[SOCKET] Exam resumed: exam=${examId}`);
  });

  /**
   * exam-ended - Broadcast when exam ends
   * Can be triggered by: timer expiration, teacher action, student submission
   */
  socket.on('exam-ended', (data) => {
    const { examId, studentId, reason, timestamp } = data;

    if (!examId) {
      console.warn(`[SOCKET] Invalid exam-ended: missing examId`);
      return;
    }

    const eventData = {
      examId,
      studentId,
      reason: reason || 'Exam time expired',
      timestamp: timestamp || new Date().toISOString(),
      event: 'exam_ended',
      socketId,
    };

    // ✅ Broadcast to exam room
    io.to(`exam-${examId}`).emit('exam-ended', eventData);

    // ✅ Send specific notification to student
    if (studentId) {
      io.to(`user-${studentId}`).emit('exam-session-ended', eventData);
    }

    // ✅ Notify admin dashboard
    io.to('admin-monitor').emit('exam-event', eventData);

    console.log(`[SOCKET] Exam ended: exam=${examId}, student=${studentId}, reason=${reason}`);
  });

  /**
   * session-status-update - Sync exam session state changes in real-time
   * Called when: student connects camera, side camera connects, violations detected, etc.
   * Allows teacher dashboard to update instantly without polling
   */
  socket.on('session-status-update', (data) => {
    const { examId, sessionId, studentId, updates, timestamp } = data;

    if (!examId || !sessionId) {
      console.warn(`[SOCKET] Invalid session-status-update: missing examId or sessionId`);
      return;
    }

    const eventData = {
      examId,
      sessionId,
      studentId,
      updates,
      timestamp: timestamp || new Date().toISOString(),
      socketId,
    };

    // ✅ Broadcast to exam room (all participants see same status)
    io.to(`exam-${examId}`).emit('session-status-changed', eventData);

    // ✅ Notify admin dashboard
    io.to('admin-monitor').emit('session-event', eventData);

    console.log(`[SOCKET] Session status updated: session=${sessionId}, updates=`, updates);
  });

  // ===== VIOLATION & WARNING EVENTS =====

  /**
   * violation-event - Real-time violation detection
   * Emitted by: AI detection engine, proctoring service
   * Broadcasts to: exam room, admin monitor, user room
   */
  socket.on('violation-event', (data) => {
    const { examId, studentId, type, severity, timestamp, details } = data;

    if (!examId) {
      console.warn(`[SOCKET] Invalid violation-event: missing examId`);
      return;
    }

    const eventData = {
      examId,
      studentId,
      type: type || 'unknown',
      severity: severity || 'medium',
      timestamp: timestamp || new Date().toISOString(),
      details,
      socketId,
    };

    // ✅ Broadcast to all participants in exam room
    io.to(`exam-${examId}`).emit('violation-detected', eventData);

    // ✅ Broadcast to admin monitoring dashboard
    io.to('admin-monitor').emit('new-violation', eventData);

    // ✅ Notify affected student
    if (studentId) {
      io.to(`user-${studentId}`).emit('violation-notification', eventData);
    }

    console.log(`[SOCKET] Violation: exam=${examId}, student=${studentId}, type=${type}, severity=${severity}`);
  });

  /**
   * warning-event - Warning issued to student
   * Teachers can issue warnings for suspicious behavior
   */
  socket.on('warning-event', (data) => {
    const { examId, studentId, message, timestamp, issuedBy } = data;

    if (!examId || !studentId) {
      console.warn(`[SOCKET] Invalid warning-event: missing examId or studentId`);
      return;
    }

    const eventData = {
      examId,
      studentId,
      message: message || 'Warning issued',
      timestamp: timestamp || new Date().toISOString(),
      issuedBy,
      socketId,
    };

    // ✅ Notify the student
    io.to(`user-${studentId}`).emit('warning-received', eventData);

    // ✅ Broadcast to exam room
    io.to(`exam-${examId}`).emit('new-warning', eventData);

    // ✅ Notify admin dashboard
    io.to('admin-monitor').emit('new-warning', eventData);

    console.log(`[SOCKET] Warning: student=${studentId}, exam=${examId}`);
  });

  // ===== CAMERA & CONNECTIVITY EVENTS =====

  /**
   * camera-status-change - Track camera connection status
   * Emitted when: front camera connects/disconnects, side camera connects/disconnects
   */
  socket.on('camera-status-change', (data) => {
    const { examId, studentId, cameraType, isActive, timestamp } = data;

    if (!examId || !cameraType) {
      console.warn(`[SOCKET] Invalid camera-status-change: missing examId or cameraType`);
      return;
    }

    const eventData = {
      examId,
      studentId,
      cameraType,  // 'front', 'side', 'phone'
      isActive,
      timestamp: timestamp || new Date().toISOString(),
      socketId,
    };

    // ✅ Broadcast to exam room
    io.to(`exam-${examId}`).emit('camera-status-update', eventData);

    // ✅ Notify admin dashboard
    io.to('admin-monitor').emit('camera-event', eventData);

    console.log(`[SOCKET] Camera ${cameraType}: ${isActive ? 'connected' : 'disconnected'} for student=${studentId}`);
  });

  /**
   * camera-offline - Camera disconnected unexpectedly
   * Different from camera-status-change - indicates unplanned disconnection
   */
  socket.on('camera-offline', (data) => {
    const { studentId, examId, cameraType, reason, timestamp } = data;

    if (!examId) {
      console.warn(`[SOCKET] Invalid camera-offline: missing examId`);
      return;
    }

    const eventData = {
      studentId,
      examId,
      cameraType: cameraType || 'unknown',
      reason: reason || 'connection lost',
      timestamp: timestamp || new Date().toISOString(),
      socketId,
    };

    // ✅ Alert exam participants
    io.to(`exam-${examId}`).emit('camera-offline-alert', eventData);

    // ✅ Alert admin monitoring
    io.to('admin-monitor').emit('camera-offline-alert', eventData);

    console.warn(`[SOCKET] Camera offline: exam=${examId}, student=${studentId}, camera=${cameraType}, reason=${reason}`);
  });

  // ===== CONNECTION LIFECYCLE =====

  // ===== WebRTC SIGNALING HANDLERS =====

  /**
   * webrtc-offer - Student sends WebRTC offer to teacher
   * 
   * Flow:
   *   1. Student (mobile) creates offer with media stream
   *   2. Student emits 'webrtc-offer' with examId, studentId, offer
   *   3. Server receives and broadcasts to 'admin-monitor' room (all teachers)
   *   4. Teacher receives 'webrtc-offer-from-mobile' event
   *   5. Teacher creates answer and sends back
   */
  socket.on('webrtc-offer', (data) => {
    const { examId, studentId, offer, socketId: mobileSocketId } = data;

    if (!examId || !studentId || !offer) {
      console.warn('[WEBRTC] Invalid offer: missing examId, studentId, or offer');
      return;
    }

    console.log(`[WEBRTC] Received offer from student: ${studentId} in exam: ${examId}`);

    // Store mobile socket ID for response routing
    const offerData = {
      examId,
      studentId,
      offer,
      mobileSocketId: mobileSocketId || socketId,
      timestamp: new Date().toISOString(),
    };

    // ✅ Broadcast offer to all teachers monitoring this exam
    io.to(`admin-monitor`).emit('webrtc-offer-from-mobile', offerData);

    // ✅ Also broadcast to exam-specific room for teachers in this exam
    io.to(`exam-${examId}`).emit('webrtc-offer-from-mobile', offerData);

    console.log(`[WEBRTC] Offer relayed to teachers for exam: ${examId}`);
  });

  /**
   * teacher-answer - Teacher sends WebRTC answer back to student
   * 
   * Flow:
   *   1. Teacher creates answer from offer
   *   2. Teacher emits 'teacher-answer' with examId, studentId, answer
   *   3. Server receives and sends to specific student socket
   *   4. Student receives 'teacher-answer' event
   *   5. Student sets remote description and connection established
   */
  const handleTeacherAnswer = (data) => {
    const { examId, studentId, answer, mobileSocketId } = data;

    if (!examId || !studentId || !answer) {
      console.error('[WEBRTC] Invalid answer: missing parameters');
      return;
    }

    console.log(`[WEBRTC] Received teacher-answer from teacher for student: ${studentId} exam: ${examId}`);

    const answerData = {
      examId,
      studentId,
      answer,
      timestamp: new Date().toISOString(),
    };

    // ✅ Relay answer to the mobile socket if available
    if (mobileSocketId) {
      io.to(mobileSocketId).emit('teacher-answer', answerData);
    }

    // ✅ Fallback relay to student user room
    io.to(`user-${studentId}`).emit('teacher-answer', answerData);

    console.log(`[WEBRTC] Teacher answer relayed to student: ${studentId}`);
  };

  socket.on('teacher-answer', handleTeacherAnswer);
  socket.on('webrtc-answer', handleTeacherAnswer); // backward compatibility

  /**
   * webrtc-ice-candidate - Exchange ICE candidates for NAT traversal
   * 
   * ICE candidates are essential for establishing peer connection across NAT/firewalls
   * Both student and teacher emit candidates continuously during connection setup
   * 
   * Flow:
   *   1. Student emits ICE candidate with role='mobile'
   *   2. Server relays to teachers (admin-monitor room)
   *   3. Teacher emits ICE candidate with role='teacher'
   *   4. Server relays to student (user-{studentId})
   */
  socket.on('webrtc-ice-candidate', (data) => {
    const { examId, studentId, candidate, role, mobileSocketId } = data;

    if (!examId || !candidate) {
      console.warn('[WEBRTC] Invalid ICE candidate: missing examId or candidate');
      return;
    }

    const candidateData = {
      examId,
      studentId,
      candidate,
      role: role || 'unknown',
      timestamp: new Date().toISOString(),
    };

    if (role === 'mobile' || role === 'student') {
      // ✅ Relay ICE candidate from student to all teachers
      console.log(`[WEBRTC] Received ICE candidate from student ${studentId}`);
      io.to('admin-monitor').emit('webrtc-ice-candidate-from-mobile', candidateData);
      io.to(`exam-${examId}`).emit('webrtc-ice-candidate-from-mobile', candidateData);
    } else if (role === 'teacher' || role === 'admin') {
      // ✅ Relay ICE candidate from teacher to student
      console.log(`[WEBRTC] Received ICE candidate from teacher for student ${studentId}`);
      io.to(`user-${studentId}`).emit('webrtc-ice-candidate', candidateData);
      if (mobileSocketId) {
        io.to(mobileSocketId).emit('webrtc-ice-candidate', candidateData);
      }
    }
  });

  /**
   * webrtc-mobile-disconnect - Student disconnects WebRTC
   * Notify teacher that mobile is no longer streaming
   */
  socket.on('webrtc-mobile-disconnect', (data) => {
    const { studentId, examId } = data;

    console.log(`[WEBRTC] Mobile disconnect: student=${studentId}, exam=${examId}`);

    // Notify all teachers that this student is no longer streaming
    io.to('admin-monitor').emit('webrtc-mobile-disconnected', {
      studentId,
      examId,
      timestamp: new Date().toISOString(),
    });

    io.to(`exam-${examId}`).emit('webrtc-mobile-disconnected', {
      studentId,
      examId,
      timestamp: new Date().toISOString(),
    });
  });

  /**
   * socket-disconnect-notification - Handle socket disconnection
   * Alert relevant rooms that a mobile socket disconnected (often abruptly)
   */
  socket.on('socket-disconnect-notification', (data) => {
    const { mobileSocketId, studentId, examId } = data;

    console.log(`[WEBRTC] Socket disconnected: mobile=${mobileSocketId}, student=${studentId}`);

    io.to('admin-monitor').emit('mobile-socket-disconnected', {
      socketId: mobileSocketId,
      studentId,
      examId,
      timestamp: new Date().toISOString(),
    });
  });

  // ===== CONNECTION LIFECYCLE =====

  /**
   * disconnect - Client disconnected
   * Notify all exam rooms that this participant left
   * Broadcasts updated active students list
   */
  socket.on('disconnect', () => {
    console.log(`[SOCKET] Client disconnected: ${socketId}`);

    // ✅ Notify all rooms that this socket left
    // Socket.io automatically removes socket from all rooms on disconnect
    // But we still need to broadcast to other connected clients
    
    const rooms = socket.rooms;
    if (rooms) {
      rooms.forEach(room => {
        // Broadcast participant disconnected to all other clients in room
        io.to(room).emit('participant-disconnected', {
          socketId,
          timestamp: new Date().toISOString(),
        });

        // For exam rooms, broadcast updated participant list
        if (room.startsWith('exam-')) {
          const examId = room.replace('exam-', '');
          io.to(room).emit('active-participants-updated', {
            examId,
            socketId: null,  // Indicates this socket is no longer active
            timestamp: new Date().toISOString(),
          });
        }
      });
    }
  });

  /**
   * error - Socket error handler
   */
  socket.on('error', (error) => {
    console.error(`[SOCKET] Socket error for ${socketId}:`, error);
  });
});

/**
 * ===== DUAL STREAM SYNCHRONIZER EVENTS =====
 * These are triggered by the AI detection engine
 */

// Listen for merged detection events from dual camera synchronizer
dualStreamSync.onEvent((event) => {
  // event contains: event_type, confidence, timestamp, studentId, camera_source, examId
  
  if (event.examId) {
    // Broadcast to all participants in exam
    io.to(`exam-${event.examId}`).emit('merged-detection-event', {
      ...event,
      timestamp: event.timestamp || new Date().toISOString(),
    });
  }

  // Broadcast to admin monitoring dashboard
  io.to('admin-monitor').emit('merged-detection-event', {
    ...event,
    timestamp: event.timestamp || new Date().toISOString(),
  });
});

// Listen for cheating events (high confidence violations)
dualStreamSync.on('cheating', (cheatEvent) => {
  console.warn('[CHEATING DETECTED]:', cheatEvent);

  if (cheatEvent.examId) {
    // Alert exam participants
    io.to(`exam-${cheatEvent.examId}`).emit('cheating-detected', {
      ...cheatEvent,
      timestamp: cheatEvent.timestamp || new Date().toISOString(),
    });
  }

  // Alert admin monitoring
  io.to('admin-monitor').emit('cheating-detected', {
    ...cheatEvent,
    timestamp: cheatEvent.timestamp || new Date().toISOString(),
  });
});

// Patch: Intercept front and side camera frame endpoints to feed synchronizer
const proctoringController = require('./controllers/proctoringController');
const phoneCameraController = require('./controllers/phoneCameraController');

// Wrap original handlers to push frames to synchronizer
const origProcessFrontCameraFrame = proctoringController.processFrontCameraFrame;
proctoringController.processFrontCameraFrame = async (req, res) => {
  try {
    const { sessionId, examId, frame, timestamp, dimensions, metadata } = req.body;
    const studentId = req.user?._id || metadata?.studentId;
    if (studentId && frame) {
      req.dualStreamSync.addFrame({
        studentId,
        camera_source: 'front',
        timestamp: timestamp || Date.now(),
        frame,
        examId,
        sessionId,
        dimensions,
        metadata,
      });
    }
  } catch (e) { /* ignore for sync */ }
  return origProcessFrontCameraFrame(req, res);
};

const origReceivePhoneFrame = phoneCameraController.receivePhoneFrame;
phoneCameraController.receivePhoneFrame = async (req, res) => {
  try {
    const { examId, frame, timestamp, dimensions, metadata, sessionId } = req.body;
    const studentId = req.user?._id || req.user?.id;
    if (studentId && frame) {
      req.dualStreamSync.addFrame({
        studentId,
        camera_source: 'side',
        timestamp: timestamp || Date.now(),
        frame,
        examId,
        sessionId,
        dimensions,
        metadata: {
          ...(metadata || {}),
          studentId,
          camera_source: 'phone-camera',
        },
      });
    }
  } catch (e) { /* ignore for sync */ }
  return origReceivePhoneFrame(req, res);
};

// MongoDB Connection
mongoose.connect(MONGODB_URI)
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB error:', err));

const PORT = parseInt(process.env.PORT, 10) || 5000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Stop the running process or set PORT to a different value.`);
    process.exit(1);
  }
  console.error('Server error:', err);
  process.exit(1);
});
