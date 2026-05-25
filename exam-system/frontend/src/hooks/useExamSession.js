/**
 * Hook for managing exam session initialization and lifecycle
 */
import { useCallback, useRef, useEffect } from 'react';
import { examSessionAPI } from '../services/api';

export const useExamSession = (examId, userId, socket) => {
  const sessionIdRef = useRef(null);

  /**
   * Create exam session and emit events
   */
  const initializeSession = useCallback(async () => {
    if (!examId || !userId) {
      throw new Error('Missing examId or userId');
    }

    try {
      // Create session in backend
      const response = await examSessionAPI.create({
        studentId: userId,
        examId,
        startTime: new Date(),
        ipAddress: 'client',
        userAgent: navigator.userAgent,
        deviceId: localStorage.getItem('deviceId') || `device-${Date.now()}`,
      });

      const sessionId = response.data._id;
      sessionIdRef.current = sessionId;

      // Emit socket event for real-time notification
      if (socket) {
        socket.emit('exam-started', {
          examId,
          studentId: userId,
          sessionId,
          timestamp: new Date().toISOString(),
        });
      }

      return {
        sessionId,
        success: true,
      };
    } catch (error) {
      console.error('Failed to initialize exam session:', error);
      return {
        success: false,
        error: error?.response?.data?.message || error?.message || 'Unknown error',
      };
    }
  }, [examId, userId, socket]);

  /**
   * Update session status (running, submitted, terminated, etc.)
   */
  const updateSessionStatus = useCallback(async (status, details = {}) => {
    if (!sessionIdRef.current) {
      throw new Error('No active session');
    }

    try {
      const response = await examSessionAPI.updateStatus(sessionIdRef.current, {
        sessionStatus: status,
        ...details,
      });
      return { success: true, data: response.data };
    } catch (error) {
      console.error('Failed to update session status:', error);
      return { success: false, error: error?.message || 'Unknown error' };
    }
  }, []);

  /**
   * Log violation count update
   */
  const updateViolationCount = useCallback(async (count, details = {}) => {
    if (!sessionIdRef.current) {
      throw new Error('No active session');
    }

    try {
      const response = await examSessionAPI.updateViolations(sessionIdRef.current, {
        violationCount: count,
        ...details,
      });
      return { success: true, data: response.data };
    } catch (error) {
      console.error('Failed to update violations:', error);
      return { success: false, error: error?.message || 'Unknown error' };
    }
  }, []);

  /**
   * Get current session ID
   */
  const getSessionId = useCallback(() => sessionIdRef.current, []);

  /**
   * Cleanup session on unmount
   */
  useEffect(() => {
    // Setup: No setup needed for cleanup-only effect
    // Cleanup: Session cleanup will happen here if needed
    return () => {
      // Could emit session-cleanup event here if needed
    };
  }, []);

  return {
    initializeSession,
    updateSessionStatus,
    updateViolationCount,
    getSessionId,
    sessionId: sessionIdRef.current,
  };
};

export default useExamSession;
