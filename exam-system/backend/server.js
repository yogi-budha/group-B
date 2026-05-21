const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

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

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:3000',
    methods: ['GET', 'POST']
  }
});

// Middleware
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:3000', credentials: true }));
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

const secondaryCameraServiceProcess = startPythonSecondaryCameraService();

// Make io accessible to routes
app.use((req, res, next) => {
  req.io = io;
  next();
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/exams', examRoutes);
app.use('/api/questions', questionRoutes);
app.use('/api/results', resultRoutes);
app.use('/api/violations', violationRoutes);
app.use('/api/proctoring', proctoringRoutes);
app.use('/api/users', userRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/evidence', evidenceRoutes);
app.use('/api/warnings', warningRoutes);
app.use('/api/camera-logs', cameraLogRoutes);
app.use('/api/exam-sessions', examSessionRoutes);

app.get('/api/health', (req, res) => res.json({ status: 'OK', timestamp: new Date() }));

// Socket.IO for real-time violation monitoring
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  socket.on('join-exam', ({ examId, userId }) => {
    socket.join(`exam-${examId}`);
    socket.join(`admin-monitor`);
    console.log(`User ${userId} joined exam ${examId}`);
  });

  socket.on('violation-event', (data) => {
    // Broadcast to admin monitoring room
    io.to('admin-monitor').emit('new-violation', data);
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

// MongoDB Connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/examSystem')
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
