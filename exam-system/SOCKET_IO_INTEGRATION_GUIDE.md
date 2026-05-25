# Socket.IO Integration Guide

## Overview

Socket.IO has been integrated into your MERN ExamShield project for real-time exam monitoring and communication.

### What's New

1. **Backend**: Modular socket event handlers in `/backend/socket/examEvents.js`
2. **Frontend**: Enhanced `socketService.js` with exam-specific methods
3. **Integration Helper**: `examSocketIntegration.js` with practical examples and hooks

## Quick Start

### Backend Setup (Already Done ✓)

Socket.IO is already configured in `server.js`:
- Server listens on same HTTP server as Express
- CORS configured for frontend URL
- Automatic reconnection enabled
- Auto-join rooms on reconnect

### Frontend Setup

#### 1. Connect Socket in App.js (Usually Already Done)

```javascript
import { useSocket } from '@/hooks/useSocket';

function App() {
  const { isConnected } = useSocket();
  
  // Socket is now connected and available globally
  return <Routes>...</Routes>;
}
```

#### 2. Use Socket in Your Exam Component

**Option A: Simple Join/Leave**

```javascript
import { socketService } from '@/services/socketService';

function ExamPage() {
  const { examId, userId } = useParams();
  const role = 'student';

  useEffect(() => {
    // Join exam when component mounts
    if (socketService.isSocketConnected()) {
      socketService.joinExam(examId, userId, role);
    }

    // Leave exam when component unmounts
    return () => {
      socketService.leaveExam(examId, userId, role);
    };
  }, [examId, userId, role]);

  return <div>{/* Exam content */}</div>;
}
```

**Option B: Full Integration with Event Listeners**

```javascript
import { 
  initializeExamSocket,
  cleanupExamSocket,
  useExamParticipants 
} from '@/services/examSocketIntegration';

function ExamPage() {
  const { examId, userId, sessionId } = useParams();
  const [participants, setParticipants] = useState({});

  useEffect(() => {
    // Initialize socket for exam
    initializeExamSocket(examId, userId, 'student');

    // Listen for participant updates
    return () => {
      cleanupExamSocket(examId, userId, 'student');
    };
  }, [examId, userId]);

  return <div>{/* Exam content */}</div>;
}
```

## Available Methods

### Socket Service Methods

#### `socketService.joinExam(examId, userId, role, sessionId)`
Join an exam room and setup communication channel.

**Example:**
```javascript
socketService.joinExam('exam-123', 'user-456', 'student', 'session-789');
```

**Triggers Server Event:** `join-exam`  
**Receives Response:** `joined-exam-success`

---

#### `socketService.leaveExam(examId, userId, role)`
Leave an exam room and cleanup.

**Example:**
```javascript
socketService.leaveExam('exam-123', 'user-456', 'student');
```

**Triggers Server Event:** `leave-exam`  
**Receives Response:** `left-exam-success`

---

#### `socketService.emitExamEvent(eventName, data)`
Broadcast an exam-related event to the exam room.

**Example:**
```javascript
socketService.emitExamEvent('exam-started', {
  examId: 'exam-123',
  studentId: 'user-456',
  sessionId: 'session-789'
});
```

---

#### `socketService.onExamEvent(eventName, callback)`
Listen for exam events. Returns cleanup function.

**Example:**
```javascript
const cleanup = socketService.onExamEvent('participant-connected', (data) => {
  console.log('New participant:', data.userId);
});

// Later: cleanup to stop listening
cleanup();
```

---

### Event Reference

#### Server → Frontend Events (Listen with `onExamEvent`)

| Event | Data | When Sent |
|-------|------|-----------|
| `participant-connected` | `{ userId, role, socketId, sessionId, timestamp }` | Someone joins exam |
| `participant-disconnected` | `{ userId, role, socketId, timestamp }` | Someone leaves exam |
| `active-participants-updated` | `{ examId, leftSocketId, timestamp }` | Participant list changed |
| `exam-started` | `{ examId, studentId, sessionId, timestamp }` | Exam begins |
| `exam-ended` | `{ examId, studentId, sessionId, reason, timestamp }` | Exam finishes |
| `exam-state-updated` | `{ examId, state, data, timestamp }` | State changes (pause, resume, etc.) |

#### Frontend → Server Events (Emit with `emitExamEvent`)

| Event | Data | When Sent |
|-------|------|-----------|
| `join-exam` | `{ examId, userId, role, sessionId }` | Student/Teacher joins |
| `leave-exam` | `{ examId, userId, role }` | Student/Teacher leaves |
| `exam-started` | `{ examId, studentId, sessionId }` | Exam begins |
| `exam-ended` | `{ examId, studentId, sessionId, reason }` | Exam ends |
| `exam-state-update` | `{ examId, state, data }` | State changes |

## Room Architecture

### `exam-{examId}`
All participants in a specific exam receive broadcasts.
- **Members**: All students taking exam + all teachers monitoring
- **Use Case**: Broadcast exam state to all participants

### `user-{userId}`
Personal messages to a specific user.
- **Members**: Only that user's socket
- **Use Case**: Send individual notifications

### `admin-monitor`
All monitoring teachers/admins.
- **Members**: Teacher and admin sockets
- **Use Case**: Broadcast to monitoring dashboard

## Auto-Reconnection

The socket automatically reconnects if connection drops:

```javascript
// Automatic - no action needed!
// socketService handles:
// - Detecting disconnection
// - Exponential backoff reconnection attempts
// - Rejoining all previous rooms
// - Notifying components of state changes
```

To react to reconnection in your component:

```javascript
useEffect(() => {
  const cleanup = socketService.onConnectionStateChange((state) => {
    if (state === 'reconnected') {
      console.log('Socket reconnected, exam state restored');
      // Refresh exam state if needed
    }
  });

  return cleanup;
}, []);
```

## Common Patterns

### Pattern 1: Teacher Dashboard Real-Time Updates

```javascript
function TeacherDashboard() {
  const [exams, setExams] = useState([]);

  useEffect(() => {
    socketService.joinExam('admin-monitor', userId, 'teacher');

    const cleanup1 = socketService.onExamEvent('exam-started', (data) => {
      // Update exam list
    });

    const cleanup2 = socketService.onExamEvent('exam-ended', (data) => {
      // Remove from active exams
    });

    return () => {
      socketService.leaveExam('admin-monitor', userId, 'teacher');
      cleanup1();
      cleanup2();
    };
  }, [userId]);

  return <div>{/* Dashboard */}</div>;
}
```

### Pattern 2: Student Exam Session

```javascript
function ExamPage() {
  const { examId, sessionId } = useParams();
  const userId = useAuth().userId;

  useEffect(() => {
    // Join exam
    socketService.joinExam(examId, userId, 'student', sessionId);

    // Listen for notifications
    const cleanups = [
      socketService.onExamEvent('exam-ended', () => {
        // Show submission complete
      }),
    ];

    return () => {
      socketService.leaveExam(examId, userId, 'student');
      cleanups.forEach(c => c());
    };
  }, [examId, sessionId, userId]);

  return <div>{/* Exam content */}</div>;
}
```

### Pattern 3: Auto-Reconnect Exam Recovery

```javascript
function ExamPage() {
  const { examId, sessionId } = useParams();
  const userId = useAuth().userId;

  // Initial join
  useEffect(() => {
    if (socketService.isSocketConnected()) {
      socketService.joinExam(examId, userId, 'student', sessionId);
    }
  }, [examId, sessionId, userId]);

  // Rejoin on reconnection
  useEffect(() => {
    return socketService.onConnectionStateChange((state) => {
      if (state === 'reconnected') {
        socketService.joinExam(examId, userId, 'student', sessionId);
      }
    });
  }, [examId, sessionId, userId]);

  return <div>{/* Exam content */}</div>;
}
```

## Debugging

Check socket diagnostics:

```javascript
// In browser console
socketService.getDiagnostics()

// Output:
{
  isConnected: true,
  socketId: "abc123xyz",
  status: "connected",
  joinedRooms: ["exam-123", "user-456"],
  activeListeners: { 
    "participant-connected": 2,
    "exam-started": 1
  },
  reconnectAttempts: 0,
  uptime: 45621 // milliseconds
}
```

## Troubleshooting

### Socket not connecting?
- Check `REACT_APP_SOCKET_URL` environment variable
- Ensure backend is running on port 5000 (or configured port)
- Check browser console for connection errors

### Events not received?
- Verify event names match exactly (case-sensitive)
- Check that socket is connected: `socketService.isSocketConnected()`
- Ensure listeners are setup before events are emitted

### Lost connection?
- Check network connection
- Socket auto-reconnects (watch `onConnectionStateChange`)
- Rejoin rooms on reconnection (use pattern from above)

## File Structure

```
backend/
  socket/
    examEvents.js          ← Modular exam event handlers
  server.js               ← Updated to use examEvents

frontend/
  src/services/
    socketService.js               ← Core socket service (enhanced)
    examSocketIntegration.js        ← Helper functions & examples
  src/hooks/
    useSocket.js                   ← Hook for connecting socket
```

## Next Steps

1. **Test socket connection**: Open browser console and run `socketService.getDiagnostics()`
2. **Integrate into ExamPage**: Follow examples in `examSocketIntegration.js`
3. **Test join/leave**: Try joining exam and watch console logs
4. **Implement live participant list**: Use `useExamParticipants` hook
5. **Add real-time updates**: Listen for exam-started, exam-ended events

## Support

For issues or questions:
- Check browser DevTools console for socket logs
- Run `socketService.getDiagnostics()` to verify connection state
- Check backend logs for server-side socket events
