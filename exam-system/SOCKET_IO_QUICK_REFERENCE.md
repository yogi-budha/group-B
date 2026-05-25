# Socket.IO Integration - Quick Reference

## Import

```javascript
import { socketService } from '@/services/socketService';
```

## Main Methods

### Join Exam
```javascript
socketService.joinExam(examId, userId, role, sessionId)
// Example:
socketService.joinExam('exam-123', 'user-456', 'student', 'session-789')
```

### Leave Exam
```javascript
socketService.leaveExam(examId, userId, role)
// Example:
socketService.leaveExam('exam-123', 'user-456', 'student')
```

### Listen to Event
```javascript
const cleanup = socketService.onExamEvent(eventName, callback)
// Returns cleanup function to unsubscribe

// Example:
const cleanup = socketService.onExamEvent('participant-connected', (data) => {
  console.log('New participant:', data.userId)
})

// Later:
cleanup()  // Stop listening
```

### Emit Event
```javascript
socketService.emitExamEvent(eventName, data)

// Example:
socketService.emitExamEvent('exam-started', {
  examId: 'exam-123',
  studentId: 'user-456'
})
```

## Common Events

| Event | Emit/Listen | When |
|-------|----------|------|
| `participant-connected` | Listen | Someone joins exam |
| `participant-disconnected` | Listen | Someone leaves exam |
| `exam-started` | Emit/Listen | Exam begins |
| `exam-ended` | Emit/Listen | Exam ends |
| `exam-state-updated` | Listen | State changes |

## Minimal Integration

```javascript
import { socketService } from '@/services/socketService';
import { useEffect } from 'react';

function ExamPage({ examId, userId, sessionId }) {
  useEffect(() => {
    // Join exam
    socketService.joinExam(examId, userId, 'student', sessionId)
    
    // Leave on unmount
    return () => socketService.leaveExam(examId, userId, 'student')
  }, [examId, userId, sessionId])

  return <div>{/* Exam content */}</div>
}
```

## With Event Listener

```javascript
import { socketService } from '@/services/socketService';
import { useEffect } from 'react';

function ExamPage({ examId, userId, sessionId }) {
  useEffect(() => {
    socketService.joinExam(examId, userId, 'student', sessionId)
    return () => socketService.leaveExam(examId, userId, 'student')
  }, [examId, userId, sessionId])

  useEffect(() => {
    // Listen for exam start
    const cleanup = socketService.onExamEvent('exam-started', (data) => {
      console.log('Exam started!')
    })
    
    return cleanup
  }, [])

  return <div>{/* Exam content */}</div>
}
```

## Check Connection

```javascript
// In browser console:
socketService.getDiagnostics()

// Quick checks:
socketService.isSocketConnected()          // true/false
socketService.getSocketId()                // 'abc123...'
socketService.getJoinedRooms()             // ['exam-123']
socketService.getStatus()                  // 'connected'
```

## Auto-Reconnect

**Already built-in** - no action needed!

If component needs to react:
```javascript
useEffect(() => {
  return socketService.onConnectionStateChange((state) => {
    if (state === 'reconnected') {
      socketService.joinExam(examId, userId, 'student')
    }
  })
}, [examId, userId])
```

## Room Names

- `exam-{examId}` - All in this exam
- `user-{userId}` - Specific user only
- `admin-monitor` - All teachers/admins

## Available in Files

- **Backend handler**: `backend/socket/examEvents.js`
- **Socket service**: `frontend/src/services/socketService.js`
- **Helper functions**: `frontend/src/services/examSocketIntegration.js`
- **Full guide**: `SOCKET_IO_INTEGRATION_GUIDE.md`
- **Code examples**: `SOCKET_IO_INTEGRATION_EXAMPLES.jsx`

## Testing

```javascript
// Test in browser console:

// 1. Check connection
socketService.getDiagnostics()

// 2. Join exam
socketService.joinExam('test-exam', 'test-user', 'student')

// 3. Listen for events
socketService.onExamEvent('participant-connected', (d) => {
  console.log('Participant:', d)
})

// 4. Emit test event
socketService.emitExamEvent('exam-started', {
  examId: 'test-exam',
  studentId: 'test-user'
})

// 5. Leave exam
socketService.leaveExam('test-exam', 'test-user', 'student')
```

## Troubleshooting

| Problem | Check |
|---------|-------|
| Not connecting | Backend running? Port 5000? Check console |
| Events not received | Socket connected? Joined room? Event name correct? |
| Memory leak | Using cleanup function from `onExamEvent()`? |
| Duplicate events | Not creating multiple socket instances? |

## No Rebuild Required ✓

Just restart your dev server:
```bash
# Backend
npm run dev     # in backend/

# Frontend
npm start       # in frontend/
```

---

**Ready to use!** Follow minimal integration above to get started.
