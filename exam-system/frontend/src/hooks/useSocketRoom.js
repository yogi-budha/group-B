import { useEffect, useRef, useCallback } from 'react';
import { socketService } from '../services/socketService';

/**
 * ==================================================================================
 * useSocketRoom HOOK - Room-based Socket.IO Communication
 * ==================================================================================
 * 
 * Purpose:
 *   - Manage joining/leaving Socket.IO rooms
 *   - Automatically cleanup room membership on unmount
 *   - Provide room-specific event listeners
 *   - Track connected users in a room
 * 
 * Why use this?
 *   - Socket.IO rooms are the primary way to broadcast to specific groups
 *   - Exam room: only students/teachers in that exam receive messages
 *   - User room: only that specific user receives personal messages
 *   - Admin room: only teachers/admins receive monitoring data
 * 
 * Room naming conventions (used throughout the system):
 *   - 'exam-{examId}': All participants in an exam
 *   - 'user-{userId}': Personal messages to a specific user
 *   - 'admin-monitor': Teachers/admins monitoring all exams
 *   - 'session-{sessionId}': Specific exam session
 * 
 * Usage Example 1 - Join exam room:
 *   const { isConnected, sendToRoom } = useSocketRoom('exam-123');
 *   
 *   useEffect(() => {
 *     if (!isConnected) return;
 *     // Component automatically joined room on mount
 *     sendToRoom('violation-detected', { severity: 'high' });
 *   }, [isConnected, sendToRoom]);
 * 
 * Usage Example 2 - Multiple rooms:
 *   const { isConnected } = useSocketRoom(['exam-123', 'user-456', 'admin-monitor']);
 * 
 * Usage Example 3 - Join/leave dynamically:
 *   const { isConnected, joinRoom, leaveRoom } = useSocketRoom(null);
 *   
 *   const handleSelectExam = (examId) => {
 *     leaveRoom('exam-' + previousExamId);
 *     joinRoom('exam-' + examId);
 *   };
 * 
 * ==================================================================================
 */

export const useSocketRoom = (roomNames) => {
  // Track which rooms are joined
  const roomsRef = useRef(new Set());
  
  // Track if component is mounted
  const isMountedRef = useRef(true);
  
  // Normalize input: single room string → array
  const rooms = Array.isArray(roomNames) 
    ? roomNames.filter(Boolean) 
    : (roomNames ? [roomNames] : []);

  // Join initial rooms on mount
  useEffect(() => {
    if (!socketService.isSocketConnected()) {
      console.warn('[SOCKET_ROOM] Socket not connected, cannot join rooms');
      return;
    }

    // Join each room
    rooms.forEach(room => {
      if (!roomsRef.current.has(room)) {
        socketService.joinRoom(room);
        roomsRef.current.add(room);
      }
    });

    // Cleanup: leave all joined rooms on unmount or when roomNames change
    return () => {
      rooms.forEach(room => {
        if (roomsRef.current.has(room)) {
          socketService.leaveRoom(room);
          roomsRef.current.delete(room);
        }
      });
    };

  }, [rooms]);

  // Cleanup on component unmount
  useEffect(() => {
    // Setup: No setup needed for unmount cleanup
    // Cleanup: Leave all rooms and mark component as unmounted
    return () => {
      isMountedRef.current = false;
      // Leave all rooms when component unmounts
      roomsRef.current.forEach(room => {
        socketService.leaveRoom(room);
      });
      roomsRef.current.clear();
    };
  }, []);

  // Memoized function to join additional room(s)
  const joinRoom = useCallback((roomName) => {
    if (!isMountedRef.current) {
      console.warn('[SOCKET_ROOM] Cannot join room - component unmounted');
      return;
    }

    if (Array.isArray(roomName)) {
      roomName.forEach(room => {
        if (!roomsRef.current.has(room)) {
          socketService.joinRoom(room);
          roomsRef.current.add(room);
        }
      });
    } else {
      if (!roomsRef.current.has(roomName)) {
        socketService.joinRoom(roomName);
        roomsRef.current.add(roomName);
      }
    }
  }, []);

  // Memoized function to leave a room
  const leaveRoom = useCallback((roomName) => {
    if (!isMountedRef.current) {
      console.warn('[SOCKET_ROOM] Cannot leave room - component unmounted');
      return;
    }

    if (Array.isArray(roomName)) {
      roomName.forEach(room => {
        if (roomsRef.current.has(room)) {
          socketService.leaveRoom(room);
          roomsRef.current.delete(room);
        }
      });
    } else {
      if (roomsRef.current.has(roomName)) {
        socketService.leaveRoom(roomName);
        roomsRef.current.delete(roomName);
      }
    }
  }, []);

  // Memoized function to send message to all users in current room(s)
  const sendToRoom = useCallback((eventName, data) => {
    if (!isMountedRef.current) return;
    
    socketService.emit(eventName, {
      ...data,
      rooms: Array.from(roomsRef.current),
      timestamp: new Date().toISOString(),
    });
  }, []);

  // Memoized function to listen for events in room
  const onRoomEvent = useCallback((eventName, callback) => {
    if (!isMountedRef.current) {
      console.warn('[SOCKET_ROOM] Cannot register listener - component unmounted');
      return () => {};
    }

    return socketService.on(eventName, callback);
  }, []);

  return {
    // Connection and room state
    isConnected: socketService.isSocketConnected(),
    socketId: socketService.getSocketId(),
    joinedRooms: Array.from(roomsRef.current),
    
    // Room management
    joinRoom,
    leaveRoom,
    
    // Communication
    sendToRoom,
    onRoomEvent,
    
    // Direct access to underlying functions if needed
    socket: socketService.socket,
    emit: socketService.emit,
    on: socketService.on,
    off: socketService.off,
  };
};

export default useSocketRoom;
