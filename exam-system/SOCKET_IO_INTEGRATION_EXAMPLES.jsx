/**
 * ==================================================================================
 * SOCKET.IO INTEGRATION EXAMPLE - ExamPage Implementation
 * ==================================================================================
 * 
 * This file shows the exact code to add to your existing ExamPage.jsx
 * to enable real-time exam socket communication.
 * 
 * Copy these patterns into your actual ExamPage.jsx
 * 
 * ==================================================================================
 */

// ============================================================
// Add These Imports to Your ExamPage.jsx
// ============================================================

import { socketService } from '@/services/socketService';
import { useEffect, useState, useCallback } from 'react';

// ============================================================
// Add This Hook to Your ExamPage Component (Option 1 - Minimal)
// ============================================================

/**
 * Minimal Socket.IO integration
 * Just join/leave the exam on mount/unmount
 */
function useExamSocketMinimal(examId, userId, sessionId, role = 'student') {
  useEffect(() => {
    if (!examId || !userId) return;

    // Wait for socket to be ready
    const attemptJoin = () => {
      if (socketService.isSocketConnected()) {
        socketService.joinExam(examId, userId, role, sessionId);
        console.log(`✓ Joined exam ${examId}`);
      } else {
        // Retry in 500ms if not connected
        setTimeout(attemptJoin, 500);
      }
    };

    attemptJoin();

    // Leave exam on unmount
    return () => {
      socketService.leaveExam(examId, userId, role);
      console.log(`✓ Left exam ${examId}`);
    };
  }, [examId, userId, role, sessionId]);
}

// ============================================================
// Add This Hook to Your ExamPage Component (Option 2 - Full Featured)
// ============================================================

/**
 * Full Socket.IO integration with event listeners
 * Join exam, listen to events, track participants
 */
function useExamSocketFull(examId, userId, sessionId, role = 'student') {
  const [participants, setParticipants] = useState({});
  const [socketConnected, setSocketConnected] = useState(false);

  // Join exam and setup event listeners
  useEffect(() => {
    if (!examId || !userId) return;

    // Wait for socket connection
    const attemptJoin = () => {
      if (socketService.isSocketConnected()) {
        // Join exam
        socketService.joinExam(examId, userId, role, sessionId);
        setSocketConnected(true);

        // Setup event listeners
        const cleanupParticipantConnected = socketService.onExamEvent(
          'participant-connected',
          (data) => {
            console.log('Participant connected:', data);
            setParticipants(prev => ({
              ...prev,
              [data.socketId]: {
                userId: data.userId,
                role: data.role,
                connectedAt: new Date(),
              },
            }));
          }
        );

        const cleanupParticipantDisconnected = socketService.onExamEvent(
          'participant-disconnected',
          (data) => {
            console.log('Participant disconnected:', data);
            setParticipants(prev => {
              const updated = { ...prev };
              delete updated[data.socketId];
              return updated;
            });
          }
        );

        const cleanupExamStarted = socketService.onExamEvent(
          'exam-started',
          (data) => {
            console.log('Exam started:', data);
            // Handle exam started (e.g., start timer, enable submission)
          }
        );

        const cleanupExamEnded = socketService.onExamEvent(
          'exam-ended',
          (data) => {
            console.log('Exam ended:', data);
            // Handle exam ended (e.g., show results, disable submission)
          }
        );

        return () => {
          cleanupParticipantConnected();
          cleanupParticipantDisconnected();
          cleanupExamStarted();
          cleanupExamEnded();
        };
      } else {
        setTimeout(attemptJoin, 500);
      }
    };

    const cleanup = attemptJoin();

    // Cleanup on unmount
    return () => {
      socketService.leaveExam(examId, userId, role);
      setSocketConnected(false);
      if (cleanup) cleanup();
    };
  }, [examId, userId, role, sessionId]);

  // Handle reconnection
  useEffect(() => {
    return socketService.onConnectionStateChange((state) => {
      console.log('Socket state changed:', state);
      if (state === 'reconnected') {
        console.log('Reconnected, rejoining exam...');
        socketService.joinExam(examId, userId, role, sessionId);
      }
      setSocketConnected(state === 'connected' || state === 'reconnected');
    });
  }, [examId, userId, role, sessionId]);

  return { participants, socketConnected };
}

// ============================================================
// IMPLEMENTATION IN EXAMPAGE COMPONENT
// ============================================================

/**
 * Example ExamPage using socket integration
 */
function ExamPage() {
  const { examId, sessionId } = useParams();
  const { userId, role } = useAuth();

  // Use one of the hooks above (choose based on your needs)
  // Option 1: Minimal
  useExamSocketMinimal(examId, userId, sessionId, role);

  // Option 2: Full featured (uncomment if you want participants list)
  // const { participants, socketConnected } = useExamSocketFull(examId, userId, sessionId, role);

  // ... rest of your ExamPage component

  return (
    <div className="exam-container">
      {/* Your exam content */}
      <div className="exam-questions">
        {/* Questions go here */}
      </div>

      {/* Optional: Show socket status */}
      <div className="socket-status">
        {socketService.isSocketConnected() ? (
          <span className="status-connected">✓ Connected</span>
        ) : (
          <span className="status-disconnected">○ Connecting...</span>
        )}
      </div>
    </div>
  );
}

// ============================================================
// BROADCASTING EXAM EVENTS FROM TEACHER DASHBOARD
// ============================================================

/**
 * Example: Teacher broadcasts exam start to all students
 */
export function startExamBroadcast(examId, studentIds = []) {
  socketService.emitExamEvent('exam-started', {
    examId,
    studentId: studentIds[0], // or current student
    sessionId: new Date().getTime().toString(),
  });
  console.log('Exam started broadcast sent');
}

/**
 * Example: Teacher broadcasts exam end to all students
 */
export function endExamBroadcast(examId, studentId, reason = 'time-up') {
  socketService.emitExamEvent('exam-ended', {
    examId,
    studentId,
    sessionId: new Date().getTime().toString(),
    reason,
  });
  console.log('Exam ended broadcast sent');
}

// ============================================================
// REAL-TIME PARTICIPANT COUNTER (FOR MONITORING)
// ============================================================

/**
 * Component to show live participant count
 */
function ExamParticipantCounter({ examId }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const cleanup1 = socketService.onExamEvent('participant-connected', () => {
      setCount(prev => prev + 1);
    });

    const cleanup2 = socketService.onExamEvent('participant-disconnected', () => {
      setCount(prev => Math.max(0, prev - 1));
    });

    return () => {
      cleanup1();
      cleanup2();
    };
  }, [examId]);

  return (
    <div className="participant-counter">
      <span className="icon">👥</span>
      <span className="count">{count}</span>
      <span className="label">Active</span>
    </div>
  );
}

// ============================================================
// INTEGRATION CHECKLIST
// ============================================================

/*
To integrate Socket.IO into your ExamPage, follow these steps:

1. ✓ Import socketService and hooks
   import { socketService } from '@/services/socketService';

2. ✓ Add useExamSocketMinimal or useExamSocketFull hook
   useExamSocketMinimal(examId, userId, sessionId, role);

3. ✓ Test socket connection
   Open browser console: socketService.getDiagnostics()

4. ✓ Verify events are received
   Check browser console for "Participant connected" messages

5. ✓ (Optional) Add UI indicators
   Show participant count, connection status, etc.

6. ✓ (Optional) Handle exam events
   Listen to exam-started, exam-ended events

7. ✓ Deploy and test with multiple browsers
   Open exam in 2+ browser windows to test real-time updates
*/

// ============================================================
// TROUBLESHOOTING TEMPLATE
// ============================================================

/*
If socket events aren't working:

1. Check socket is connected:
   console.log(socketService.getDiagnostics());

2. Check event listeners are registered:
   // Socket should show activeListeners like:
   { "participant-connected": 1, "exam-started": 1 }

3. Check joined rooms:
   // Should show "exam-{examId}" in joinedRooms

4. Monitor backend logs:
   // Look for "[EXAM] {role} {userId} joined exam room: exam-{examId}"

5. Test manually:
   // In browser console:
   socketService.emitExamEvent('exam-started', { examId: 'test', studentId: 'test' });
   // Should broadcast to all connected sockets

6. Check CORS:
   // Make sure backend allows your frontend origin
*/

export {
  useExamSocketMinimal,
  useExamSocketFull,
  ExamPage,
  ExamParticipantCounter,
  startExamBroadcast,
  endExamBroadcast,
};
