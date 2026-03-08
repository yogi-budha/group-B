# 🛡️ ExamShieldAI — AI-Based Secure Online Examination System

A full-stack, production-ready online examination platform with real-time AI proctoring, facial recognition, and automated threat detection.

---

## 🚀 Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React.js, TailwindCSS, React Router, Axios |
| Backend | Node.js, Express.js |
| Database | MongoDB (Mongoose) |
| Real-time | Socket.io |
| AI Monitoring | Canvas API + image analysis (upgradeable to face-api.js) |
| Auth | JWT + bcrypt |

---

## 📁 Project Structure

```
exam-system/
├── backend/
│   ├── config/db.js
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── examController.js
│   │   ├── questionController.js
│   │   ├── resultController.js
│   │   ├── userController.js
│   │   └── violationController.js
│   ├── middleware/auth.js
│   ├── models/
│   │   ├── User.js
│   │   ├── Exam.js
│   │   ├── Question.js
│   │   ├── Result.js
│   │   └── Violation.js
│   ├── routes/
│   │   ├── auth.js
│   │   ├── exams.js
│   │   ├── questions.js
│   │   ├── results.js
│   │   ├── users.js
│   │   └── violations.js
│   ├── seed.js
│   ├── server.js
│   └── package.json
├── frontend/
│   └── src/
│       ├── App.js
│       ├── index.css
│       ├── components/
│       │   └── WebcamMonitor.jsx     ← AI monitoring panel
│       ├── hooks/
│       │   └── useAuth.js
│       ├── pages/
│       │   ├── LandingPage.jsx
│       │   ├── Login.jsx
│       │   ├── Register.jsx
│       │   ├── Dashboard.jsx         ← Student/Teacher/Admin views
│       │   ├── ModeTraining.jsx      ← Pre-exam readiness check
│       │   ├── ExamPage.jsx          ← Live exam with monitoring
│       │   └── ResultPage.jsx
│       └── services/
│           └── api.js
└── docker-compose.yml
```

---

## ⚙️ Quick Start

### Prerequisites
- Node.js 18+
- MongoDB running locally (or use Docker)

### 1. Clone and install

```bash
# Backend
cd backend
npm install

# Frontend
cd ../frontend
npm install
```

### 2. Configure environment

```bash
# Copy example env
cp backend/.env.example backend/.env

# Edit backend/.env:
MONGODB_URI=mongodb://localhost:27017/examSystem
JWT_SECRET=your_super_secret_key
PORT=5000
CLIENT_URL=http://localhost:3000
```

### 3. Seed demo data

```bash
cd backend
node seed.js
```

This creates:
- **Admin**: admin@exam.com / admin123
- **Teacher**: teacher@exam.com / teacher123
- **Student**: student@exam.com / student123
- Two sample exams with questions

### 4. Run the servers

```bash
# Terminal 1 - Backend
cd backend && npm run dev

# Terminal 2 - Frontend  
cd frontend && npm start
```

Open http://localhost:3000

### Docker (Alternative)

```bash
docker-compose up --build
```

---

## 👥 User Roles & Features

### 🎓 Student
- Register and login
- View available exams
- Run Mode Training check before exam
- Take exam in fullscreen mode
- View results and history

### 👨‍🏫 Teacher
- Create exams with date/time windows
- Add MCQ questions (individually or bulk)
- Manage and edit exams
- View student results for their exams

### 🔐 Admin
- View all users (student/teacher counts)
- Activate/deactivate accounts
- Monitor all violations across exams
- View all exam results
- System-wide statistics

---

## 🤖 AI Monitoring System

The `WebcamMonitor.jsx` component provides real-time monitoring using Canvas API frame analysis:

| Check | Method | Violation Type |
|-------|--------|---------------|
| Camera blocked | Brightness analysis < 15 | `camera_blocked` |
| No face present | Center-region variance analysis | `no_face` |
| Suspicious movement | Frame-diff comparison | `movement_detected` |
| Tab switching | `visibilitychange` event | `tab_switch` |
| Fullscreen exit | `fullscreenchange` event | `fullscreen_exit` |

### Upgrading to face-api.js

To add real facial recognition:

```bash
cd frontend && npm install face-api.js
```

Then replace the frame analysis in `WebcamMonitor.jsx` with:

```javascript
import * as faceapi from 'face-api.js';

// Load models
await faceapi.nets.tinyFaceDetector.loadFromUri('/models');

// In analyzeFrame():
const detections = await faceapi.detectAllFaces(video, new faceapi.TinyFaceDetectorOptions());
if (detections.length === 0) onViolation('no_face');
if (detections.length > 1) onViolation('multiple_face');
```

Download models from: https://github.com/justadudewhohacks/face-api.js/tree/master/weights

---

## 🔒 Security Features

- **JWT Authentication** — 7-day tokens, auto-logout on expiry
- **bcrypt** password hashing (12 rounds)
- **Role-based authorization** — middleware `authorize(...roles)`
- **Exam integrity**:
  - Right-click disabled
  - Copy/paste blocked
  - Forced fullscreen mode
  - Tab-switch detection
  - Page unload prevention
- **3-strike violation system** — auto-submits exam on 3rd violation
- **Real-time violation broadcasting** via Socket.io to admin dashboard

---

## 📡 API Reference

### Auth
```
POST /api/auth/register    — Register new user
POST /api/auth/login       — Login
GET  /api/auth/me          — Get current user (protected)
```

### Exams
```
GET    /api/exams           — Get all exams (role-filtered)
POST   /api/exams           — Create exam (teacher/admin)
GET    /api/exams/:id       — Get exam by ID
GET    /api/exams/:id/questions — Get exam with questions
PUT    /api/exams/:id       — Update exam (teacher/admin)
DELETE /api/exams/:id       — Delete exam (teacher/admin)
```

### Questions
```
POST /api/questions         — Add question (teacher/admin)
POST /api/questions/bulk    — Bulk add questions
PUT  /api/questions/:id     — Update question
DELETE /api/questions/:id   — Delete question
```

### Results
```
POST /api/results/submit       — Submit exam (student)
GET  /api/results/mine         — My results (student)
GET  /api/results/:id          — Get result by ID
GET  /api/results/exam/:examId — Exam results (teacher/admin)
GET  /api/results              — All results (admin)
```

### Violations
```
POST /api/violations               — Log violation (student)
GET  /api/violations/exam/:examId  — Exam violations (teacher/admin)
GET  /api/violations               — All violations (admin)
```

### Users (Admin)
```
GET    /api/users          — All users
GET    /api/users/stats    — System statistics
PUT    /api/users/:id      — Update user
DELETE /api/users/:id      — Delete user
```

---

## 🎨 Design System

- **Font**: Sora (UI) + JetBrains Mono (code/numbers)
- **Colors**: Dark navy (#0a0f1e) base, Cyan (#06b6d4) accent
- **Components**: Glassmorphism cards, animated status dots, scan-line effects
- **Animations**: Fade-in, slide-up, pulse, scanner-line CSS animations
- **Theme**: Professional dark mode, grid background texture

---

## 📊 Database Schema

```
Users:      id, name, email, password(hashed), role, isActive
Exams:      id, title, teacherId, duration, startTime, endTime, totalMarks, passingMarks
Questions:  id, examId, question, options[], correctAnswer, marks, order
Results:    id, studentId, examId, answers[], score, percentage, passed, timeTaken, autoSubmitted
Violations: id, studentId, examId, type, severity, timestamp, details
```

---

## 🔧 Environment Variables

```env
# Backend (.env)
PORT=5000
MONGODB_URI=mongodb://localhost:27017/examSystem
JWT_SECRET=change_this_in_production
JWT_EXPIRE=7d
NODE_ENV=development
CLIENT_URL=http://localhost:3000
```

---

Built with ❤️ using React, Node.js, MongoDB & Socket.io
