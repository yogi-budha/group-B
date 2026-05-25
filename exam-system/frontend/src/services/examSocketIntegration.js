/**
 * ==================================================================================
 * SOCKET.IO EXAM INTEGRATION - Quick Reference
 * ==================================================================================
 * 
 * This file shows how to integrate Socket.IO for exam monitoring and real-time updates.
 * 
 * Key Events:
 *   - participant-connected: Another participant joined the exam
 *   - participant-disconnected: A participant left the exam
 *   - exam-started: Exam began
 *   - exam-ended: Exam finished
 *   - exam-state-updated: Exam state changed (paused, resumed, etc.)
 * 
 * ==================================================================================
 */

import { socketService } from '@/services/socketService';

// ============================================================
// Example 1: Basic Exam Join/Leave in ExamPage
// ============================================================

/**
 * Initialize socket connection when exam starts
 */
export const initializeExamSocket = (examId, userId, role = 'student') => {
  try {
    // Connect socket if not already connected
    if (!socketService.isSocketConnected()) {
      console.log('Socket not connected, attempting connection...');
      // Socket connection is usually handled by useSocket hook in App.js
      // but you can manually connect if needed
    }

    // Join the exam
    socketService.joinExam(examId, userId, role);

    // Listen for exam events
    socketService.onExamEvent('participant-connected', (data) => {
      console.log('Participant joined:', data);
      // Update UI to show new participant
    });

    socketService.onExamEvent('participant-disconnected', (data) => {
      console.log('Participant left:', data);
      // Update UI to remove participant
    });

    socketService.onExamEvent('exam-started', (data) => {
      console.log('Exam started:', data);
      // Update UI to show exam is active
    });

    socketService.onExamEvent('exam-ended', (data) => {
      console.log('Exam ended:', data);
      // Update UI to show exam finished
    });

    return true;
  } catch (error) {
    console.error('Failed to initialize exam socket:', error);
    return false;
  }
};

/**
 * Clean up socket listeners when exam ends or component unmounts
 */
export const cleanupExamSocket = (examId, userId, role = 'student') => {
  try {
    socketService.leaveExam(examId, userId, role);
    console.log('Exam socket cleanup completed');
    return true;
  } catch (error) {
    console.error('Failed to cleanup exam socket:', error);
    return false;
  }
};

// ============================================================
// Example 2: Using Socket Events in useEffect
// ============================================================

export const useExamSocketIntegration = (examId, userId, sessionId, role = 'student') => {
  // useEffect for joining exam on mount
  useEffect(() => {
    if (!examId || !userId) return;

    // Wait for socket to be connected
    const checkConnection = () => {
      if (socketService.isSocketConnected()) {
        socketService.joinExam(examId, userId, role, sessionId);
      } else {
        // Retry in 500ms if not connected
        setTimeout(checkConnection, 500);
      }
    };

    checkConnection();

    // Cleanup: leave exam on unmount
    return () => {
      socketService.leaveExam(examId, userId, role);
    };
  }, [examId, userId, role, sessionId]);

  // useEffect for setting up event listeners
  useEffect(() => {
    const cleanups = [];

    // Listen for participants joining
    cleanups.push(
      socketService.onExamEvent('participant-connected', (data) => {
        console.log('New participant:', data.userId, data.role);
        // Update your component state here
      })
    );

    // Listen for participants leaving
    cleanups.push(
      socketService.onExamEvent('participant-disconnected', (data) => {
        console.log('Participant left:', data.userId);
        // Update your component state here
      })
    );

    // Cleanup all listeners on unmount
    return () => {
      cleanups.forEach(cleanup => cleanup());
    };
  }, []);
};

// ============================================================
// Example 3: Broadcasting Exam Events from Teacher Dashboard
// ============================================================

export const broadcastExamStart = (examId, studentId, sessionId) => {
  socketService.emitExamEvent('exam-started', {
    examId,
    studentId,
    sessionId,
  });
};

export const broadcastExamEnd = (examId, studentId, sessionId, reason = 'submitted') => {
  socketService.emitExamEvent('exam-ended', {
    examId,
    studentId,
    sessionId,
    reason,
  });
};

export const broadcastExamStateUpdate = (examId, state, data = {}) => {
  socketService.emit('exam-state-update', {
    examId,
    state,
    data,
  });
};

// ============================================================
// Example 4: Real-Time Participant List (Teacher Dashboard)
// ============================================================

export const useExamParticipants = (examId) => {
  const [participants, setParticipants] = useState({});

  useEffect(() => {
    if (!examId) return;

    const handleParticipantConnected = (data) => {
      setParticipants(prev => ({
        ...prev,
        [data.socketId]: {
          userId: data.userId,
          role: data.role,
          connectedAt: new Date(),
        },
      }));
    };

    const handleParticipantDisconnected = (data) => {
      setParticipants(prev => {
        const updated = { ...prev };
        delete updated[data.socketId];
        return updated;
      });
    };

    const cleanup1 = socketService.onExamEvent('participant-connected', handleParticipantConnected);
    const cleanup2 = socketService.onExamEvent('participant-disconnected', handleParticipantDisconnected);

    return () => {
      cleanup1();
      cleanup2();
    };
  }, [examId]);

  return participants;
};

// ============================================================
// Example 5: Auto-Reconnect with Exam Rejoin
// ============================================================

export const useExamSocketReconnection = (examId, userId, role = 'student') => {
  useEffect(() => {
    const handleReconnect = () => {
      console.log('Socket reconnected, rejoining exam...');
      socketService.joinExam(examId, userId, role);
    };

    const cleanup = socketService.onConnectionStateChange((state) => {
      if (state === 'reconnected') {
        handleReconnect();
      }
    });

    return cleanup;
  }, [examId, userId, role]);
};

// ============================================================
// Example 6: Integration in ExamPage Component
// ============================================================

/*
In your ExamPage.jsx, you would use it like this:

import { useExamSocketIntegration } from '@/services/socketService';

function ExamPage() {
  const { examId, userId, sessionId } = useParams();
  const role = 'student'; // or get from auth context

  // Setup socket integration for this exam
  useExamSocketIntegration(examId, userId, sessionId, role);

  // Rest of component...
  return (
    <div>
      {/* Exam content */}
    </div>
  );
}
*/

// ============================================================
// Socket.IO Event Reference
// ============================================================

/**
 * FRONTEND -> SERVER EVENTS (Frontend emits, Server receives)
 * 
 * join-exam: { examId, userId, role, sessionId }
 *   - Sent when student/teacher joins an exam
 * 
 * leave-exam: { examId, userId, role }
 *   - Sent when student/teacher leaves an exam
 * 
 * exam-started: { examId, studentId, sessionId }
 *   - Sent when exam begins
 * 
 * exam-ended: { examId, studentId, sessionId, reason }
 *   - Sent when exam finishes
 * 
 * exam-state-update: { examId, state, data }
 *   - Generic state change notification
 * 
 * ================================================================
 * 
 * SERVER -> FRONTEND EVENTS (Server emits, Frontend receives)
 * 
 * joined-exam-success: { examId, socketId, message }
 *   - Confirmation that socket joined exam room
 * 
 * left-exam-success: { examId, message }
 *   - Confirmation that socket left exam room
 * 
 * participant-connected: { userId, role, socketId, sessionId, timestamp }
 *   - Someone joined the exam (all participants get this)
 * 
 * participant-disconnected: { userId, role, socketId, timestamp }
 *   - Someone left the exam (all participants get this)
 * 
 * active-participants-updated: { examId, leftSocketId, timestamp }
 *   - Participant list updated
 * 
 * exam-started: { examId, studentId, sessionId, timestamp }
 *   - Broadcast when exam begins
 * 
 * exam-ended: { examId, studentId, sessionId, reason, timestamp }
 *   - Broadcast when exam ends
 * 
 * exam-state-updated: { examId, state, data, timestamp }
 *   - Generic state change broadcast
 * 
 * ================================================================
 * 
 * ROOM ARCHITECTURE:
 * 
 * exam-{examId}
 *   - All participants in this specific exam
 *   - Joined by: all students taking exam + all teachers monitoring
 *   - Events broadcast to this room are seen by everyone in exam
 * 
 * user-{userId}
 *   - Personal messages to individual user
 *   - Joined by: the user's own socket
 *   - Can send direct notifications to specific user
 * 
 * admin-monitor
 *   - All teachers/admins monitoring exams
 *   - Joined by: teacher/admin sockets
 *   - Broadcast exam events to monitoring dashboard
 * 
 * ================================================================
 */

export default {
  initializeExamSocket,
  cleanupExamSocket,
  useExamSocketIntegration,
  useExamParticipants,
  useExamSocketReconnection,
  broadcastExamStart,
  broadcastExamEnd,
  broadcastExamStateUpdate,
};
