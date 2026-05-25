/**
 * ==================================================================================
 * EXAM EVENT HANDLERS - Socket.IO Event Module
 * ==================================================================================
 * 
 * Purpose:
 *   - Handle all exam-related Socket.IO events
 *   - Manage exam room membership and state transitions
 *   - Broadcast exam events to relevant participants
 *   - Track active students in real-time
 *   - Keep this module focused on exam events only
 * 
 * Event Structure:
 *   - join-exam: Student/Teacher joins an exam
 *   - leave-exam: Student/Teacher leaves an exam
 *   - exam-started: Exam begins (broadcast event)
 *   - exam-ended: Exam ends (broadcast event)
 *   - exam-state-update: Any state change notification
 *   - get-active-students: Request active student list
 * 
 * Usage in server.js:
 *   const examEvents = require('./socket/examEvents');
 *   examEvents.register(io, socket);
 * 
 * ==================================================================================
 */

const studentTracker = require('./activeStudentTracker');

/**
 * Register all exam event handlers
 * @param {Server} io - Socket.IO server instance
 * @param {Socket} socket - Individual socket connection
 */
function registerExamEvents(io, socket) {
  /**
   * join-exam - Join an exam and its monitoring room
   * 
   * Client emits: { examId, userId, role, sessionId }
   * Server broadcasts to exam room:
   *   - participant-connected: Notify other participants
   *   - active-participants-updated: Update participant list
   * 
   * Rooms created/joined:
   *   - exam-{examId}: All participants in this exam
   *   - user-{userId}: Personal messages to this user
   *   - admin-monitor: All teachers/admins (if role=teacher/admin)
   */
  socket.on('join-exam', ({ examId, userId, role = 'student', sessionId }) => {
    try {
      if (!examId) {
        console.warn(`[SOCKET] Invalid join-exam: missing examId`);
        socket.emit('error', { message: 'Missing examId parameter' });
        return;
      }

      const examRoom = `exam-${examId}`;
      const userRoom = `user-${userId}`;
      
      // ✅ TRACK: Add student to active tracker
      if (role === 'student') {
        studentTracker.addStudent(examId, userId, socket.id, role);
      } else {
        // Teachers/admins also tracked but marked differently
        studentTracker.addStudent(examId, userId, socket.id, role);
      }
      
      // Join exam-specific room
      socket.join(examRoom);
      console.log(`[EXAM] ${role} ${userId} joined exam room: ${examRoom}`);

      // Join user-specific room for personal messages
      if (userId) {
        socket.join(userRoom);
      }

      // Teachers and admins join monitoring room
      if (role === 'teacher' || role === 'admin') {
        socket.join('admin-monitor');
        console.log(`[EXAM] ${role} ${userId} joined admin-monitor room`);
      }

      // ✅ BROADCAST: Get current active students
      const activeStudents = studentTracker.getActiveStudents(examId);

      // Broadcast to exam room that participant connected
      io.to(examRoom).emit('participant-connected', {
        userId,
        role,
        socketId: socket.id,
        sessionId,
        timestamp: new Date().toISOString(),
      });

      // ✅ BROADCAST: Send updated active students list to admin-monitor room
      io.to('admin-monitor').emit('active-students-updated', {
        examId,
        activeStudents,
        totalCount: activeStudents.length,
        timestamp: new Date().toISOString(),
      });

      // Send acknowledgment to connecting socket
      socket.emit('joined-exam-success', {
        examId,
        socketId: socket.id,
        activeStudents,
        message: `Successfully joined exam ${examId}`,
      });

    } catch (error) {
      console.error('[EXAM] Error handling join-exam:', error);
      socket.emit('error', { message: 'Failed to join exam' });
    }
  });

  /**
   * leave-exam - Leave an exam room
   * 
   * Client emits: { examId, userId, role }
   * Server broadcasts to exam room:
   *   - participant-disconnected: Notify other participants
   *   - active-participants-updated: Update participant list
   * 
   * Rooms left:
   *   - exam-{examId}: Leave exam room
   *   - user-{userId}: (optional - keep for personal messages)
   *   - admin-monitor: (if teacher/admin)
   */
  socket.on('leave-exam', ({ examId, userId, role = 'student' }) => {
    try {
      if (!examId) {
        console.warn(`[SOCKET] Invalid leave-exam: missing examId`);
        socket.emit('error', { message: 'Missing examId parameter' });
        return;
      }

      const examRoom = `exam-${examId}`;

      // ✅ TRACK: Remove student from active tracker
      studentTracker.removeStudent(examId, userId);

      // Leave exam-specific room
      socket.leave(examRoom);
      console.log(`[EXAM] ${role} ${userId} left exam room: ${examRoom}`);

      // Leave admin monitoring room if applicable
      if (role === 'teacher' || role === 'admin') {
        // Only leave admin-monitor if socket is not in any other exams
        // (If supporting multiple simultaneous exams, check other rooms first)
        const remainingRooms = Array.from(socket.rooms).filter(r => r.startsWith('exam-'));
        if (remainingRooms.length === 0) {
          socket.leave('admin-monitor');
          console.log(`[EXAM] ${role} ${userId} left admin-monitor room`);
        }
      }

      // Broadcast to exam room that participant disconnected
      io.to(examRoom).emit('participant-disconnected', {
        userId,
        role,
        socketId: socket.id,
        timestamp: new Date().toISOString(),
      });

      // ✅ BROADCAST: Send updated active students list
      const activeStudents = studentTracker.getActiveStudents(examId);
      io.to('admin-monitor').emit('active-students-updated', {
        examId,
        activeStudents,
        totalCount: activeStudents.length,
        timestamp: new Date().toISOString(),
      });

      // Broadcast updated participant list
      io.to(examRoom).emit('active-participants-updated', {
        examId,
        leftSocketId: socket.id,
        timestamp: new Date().toISOString(),
      });

      // Send acknowledgment to leaving socket
      socket.emit('left-exam-success', {
        examId,
        message: `Successfully left exam ${examId}`,
      });

    } catch (error) {
      console.error('[EXAM] Error handling leave-exam:', error);
      socket.emit('error', { message: 'Failed to leave exam' });
    }
  });

  /**
   * exam-started - Broadcast exam start to all participants
   * 
   * Client emits: { examId, studentId, sessionId, timestamp }
   * Server broadcasts to:
   *   - exam-{examId}: All exam participants
   *   - admin-monitor: All monitoring teachers
   */
  socket.on('exam-started', (data) => {
    try {
      const { examId, studentId, sessionId, timestamp } = data;

      if (!examId) {
        console.warn(`[EXAM] Invalid exam-started: missing examId`);
        return;
      }

      const examRoom = `exam-${examId}`;
      const eventData = {
        examId,
        studentId,
        sessionId,
        timestamp: timestamp || new Date().toISOString(),
      };

      // Broadcast to exam room
      io.to(examRoom).emit('exam-started', eventData);

      // Broadcast to admin room for monitoring dashboard
      io.to('admin-monitor').emit('exam-started', eventData);

      console.log(`[EXAM] Exam started: ${examId} by student ${studentId}`);

    } catch (error) {
      console.error('[EXAM] Error handling exam-started:', error);
    }
  });

  /**
   * exam-ended - Broadcast exam end to all participants
   * 
   * Client emits: { examId, studentId, sessionId, timestamp, reason }
   * Server broadcasts to exam room and admin monitoring room
   */
  socket.on('exam-ended', (data) => {
    try {
      const { examId, studentId, sessionId, timestamp, reason } = data;

      if (!examId) {
        console.warn(`[EXAM] Invalid exam-ended: missing examId`);
        return;
      }

      const examRoom = `exam-${examId}`;
      const eventData = {
        examId,
        studentId,
        sessionId,
        reason,
        timestamp: timestamp || new Date().toISOString(),
      };

      // Broadcast to exam room
      io.to(examRoom).emit('exam-ended', eventData);

      // Broadcast to admin room
      io.to('admin-monitor').emit('exam-ended', eventData);

      console.log(`[EXAM] Exam ended: ${examId} by student ${studentId} (${reason})`);

    } catch (error) {
      console.error('[EXAM] Error handling exam-ended:', error);
    }
  });

  /**
   * exam-state-update - Generic exam state change notification
   * 
   * Client emits: { examId, state, data }
   * Server broadcasts to exam room
   */
  socket.on('exam-state-update', (data) => {
    try {
      const { examId, state, data: stateData } = data;

      if (!examId) {
        console.warn(`[EXAM] Invalid exam-state-update: missing examId`);
        return;
      }

      const examRoom = `exam-${examId}`;
      
      io.to(examRoom).emit('exam-state-updated', {
        examId,
        state,
        data: stateData,
        timestamp: new Date().toISOString(),
      });

      console.log(`[EXAM] State update for ${examId}: ${state}`);

    } catch (error) {
      console.error('[EXAM] Error handling exam-state-update:', error);
    }
  });

  /**
   * get-active-students - Request list of active students in an exam
   * 
   * Client emits: { examId }
   * Server responds with: { examId, count, students: [...] }
   */
  socket.on('get-active-students', ({ examId }, callback) => {
    try {
      if (!examId) {
        if (typeof callback === 'function') {
          callback({ error: 'Missing examId parameter' });
        }
        return;
      }

      const activeStudents = studentTracker.getActiveStudents(examId);
      
      if (typeof callback === 'function') {
        callback({
          examId,
          count: activeStudents.length,
          students: activeStudents,
          timestamp: new Date().toISOString(),
        });
      }

      console.log(`[EXAM] Retrieved ${activeStudents.length} active students for exam ${examId}`);

    } catch (error) {
      console.error('[EXAM] Error handling get-active-students:', error);
      if (typeof callback === 'function') {
        callback({ error: 'Failed to retrieve active students' });
      }
    }
  });

  /**
   * mobile-connect - Mobile device joins exam after QR scan
   * 
   * Client emits: { examId, token, userId, role, deviceInfo }
   * Server broadcasts: mobile-connected to exam room
   * 
   * Mobile devices act as secondary cameras/proctoring devices
   */
  socket.on('mobile-connect', ({ examId, token, userId, role, deviceInfo }) => {
    try {
      if (!examId || role !== 'mobile') {
        console.warn('[MOBILE] Invalid mobile-connect: missing examId or invalid role');
        socket.emit('error', { message: 'Invalid mobile connection parameters' });
        return;
      }

      const examRoom = `exam-${examId}`;
      
      // Join exam room
      socket.join(examRoom);
      console.log(`[MOBILE] Mobile device connected for user ${userId} in exam ${examRoom}`);

      // Broadcast mobile connection to exam room
      io.to(examRoom).emit('mobile-connected', {
        userId,
        examId,
        socketId: socket.id,
        deviceInfo,
        timestamp: new Date().toISOString(),
      });

      // Notify the student that mobile is ready
      const userRoom = `user-${userId}`;
      io.to(userRoom).emit('mobile-connected', {
        message: 'Mobile Connected Successfully',
        deviceId: deviceInfo?.deviceInfo,
        deviceInfo,
        timestamp: new Date().toISOString(),
      });

      // Send acknowledgment
      socket.emit('mobile-connection-success', {
        examId,
        userId,
        socketId: socket.id,
        message: 'Mobile device successfully paired with exam',
      });

      console.log(`[MOBILE] Successfully connected mobile device for user ${userId}`);

    } catch (error) {
      console.error('[MOBILE] Error handling mobile-connect:', error);
      socket.emit('error', { message: 'Failed to connect mobile device' });
    }
  });

  /**
   * ==================================================================================
   * WebRTC SIGNALING HANDLERS - Mobile Camera Streaming
   * ==================================================================================
   * 
   * Purpose:
   *   - Relay WebRTC offer/answer/ICE candidates between mobile and teacher
   *   - Only for signaling - media flows peer-to-peer
   *   - Mobile sends video stream, teacher receives it
   * 
   * Events:
   *   - webrtc-offer: Mobile sends offer to teacher
   *   - teacher-answer: Teacher replies with answer to mobile
   *   - webrtc-ice-candidate: ICE candidates from both sides
   *   - webrtc-disconnect: Clean up WebRTC connection
   * 
   * ==================================================================================
   */

  /**
   * webrtc-offer - Mobile sends WebRTC offer to teacher
   * 
   * From mobile: { examId, studentId, offer }
   * Relay to admin-monitor room
   */
  socket.on('webrtc-offer', ({ examId, studentId, offer }) => {
    try {
      if (!examId || !studentId || !offer) {
        console.warn('[WEBRTC] Invalid offer: missing parameters');
        socket.emit('error', { message: 'Invalid WebRTC offer' });
        return;
      }

      console.log(`[WEBRTC] Offer from student ${studentId} for exam ${examId}`);

      // Relay offer to admin-monitor (teachers)
      io.to('admin-monitor').emit('webrtc-offer-from-mobile', {
        examId,
        studentId,
        offer,
        socketId: socket.id,
        timestamp: new Date().toISOString(),
      });

      socket.emit('webrtc-offer-sent', {
        message: 'Offer sent to teachers',
      });

    } catch (error) {
      console.error('[WEBRTC] Error handling offer:', error);
      socket.emit('error', { message: 'Failed to send WebRTC offer' });
    }
  });

  /**
   * webrtc-answer - Teacher sends WebRTC answer to mobile
   * 
   * From teacher: { examId, studentId, answer, mobileSocketId }
   * Relay to mobile socket
   */
  const handleTeacherAnswer = ({ examId, studentId, answer, mobileSocketId }) => {
    try {
      if (!examId || !studentId || !answer) {
        console.error('[WEBRTC] Invalid teacher answer: missing parameters', {
          examId,
          studentId,
          answer,
          mobileSocketId,
        });
        socket.emit('error', { message: 'Invalid teacher answer' });
        return;
      }

      console.log(`[WEBRTC] Received teacher-answer for student ${studentId} exam ${examId} mobileSocketId=${mobileSocketId}`);

      const payload = {
        examId,
        studentId,
        answer,
        timestamp: new Date().toISOString(),
      };

      if (mobileSocketId) {
        io.to(mobileSocketId).emit('teacher-answer', payload);
      }

      // Fallback to user-specific room if direct socket id is unavailable
      io.to(`user-${studentId}`).emit('teacher-answer', payload);

      socket.emit('teacher-answer-sent', {
        message: 'Teacher answer relayed to mobile',
      });

    } catch (error) {
      console.error('[WEBRTC] Error handling teacher answer:', error);
      socket.emit('error', { message: 'Failed to send teacher answer' });
    }
  };

  socket.on('teacher-answer', handleTeacherAnswer);
  socket.on('webrtc-answer', handleTeacherAnswer); // backward compatibility

  /**
   * webrtc-ice-candidate - Relay ICE candidates from mobile/teacher
   * 
   * From mobile: { examId, studentId, candidate }
   * From teacher: { examId, studentId, candidate, mobileSocketId }
   */
  socket.on('webrtc-ice-candidate', ({ examId, studentId, candidate, mobileSocketId, role = 'mobile' }) => {
    try {
      if (!examId || !studentId || !candidate) {
        console.warn('[WEBRTC] Invalid ICE candidate: missing parameters');
        return;
      }

      console.log(`[WEBRTC] ICE candidate from ${role} ${studentId}`);

      if (role === 'mobile') {
        // Mobile sending ICE candidate to teachers
        io.to('admin-monitor').emit('webrtc-ice-candidate-from-mobile', {
          examId,
          studentId,
          candidate,
          socketId: socket.id,
          timestamp: new Date().toISOString(),
        });
      } else if (role === 'teacher' && mobileSocketId) {
        // Teacher sending ICE candidate to mobile
        io.to(mobileSocketId).emit('webrtc-ice-candidate', {
          examId,
          candidate,
          timestamp: new Date().toISOString(),
        });
      }

    } catch (error) {
      console.error('[WEBRTC] Error handling ICE candidate:', error);
    }
  });

  /**
   * webrtc-disconnect - Clean up WebRTC connection
   */
  socket.on('webrtc-disconnect', ({ examId, studentId, role = 'mobile' }) => {
    try {
      console.log(`[WEBRTC] Disconnect from ${role} ${studentId} on exam ${examId}`);

      if (role === 'mobile') {
        // Notify teachers that mobile disconnected
        io.to('admin-monitor').emit('webrtc-mobile-disconnected', {
          examId,
          studentId,
          timestamp: new Date().toISOString(),
        });
      }

    } catch (error) {
      console.error('[WEBRTC] Error handling disconnect:', error);
    }
  });

  /**
   * Socket Disconnect Handler - Clean up student tracking
   * Removed students when socket disconnects
   */
  socket.on('disconnect', () => {
    try {
      // ✅ TRACK: Clean up - remove student by socket ID
      studentTracker.removeBySocket(socket.id);

      // ✅ WEBRTC: Notify teachers of mobile disconnect
      io.to('admin-monitor').emit('mobile-socket-disconnected', {
        socketId: socket.id,
        timestamp: new Date().toISOString(),
      });
      
      console.log(`[EXAM] Socket ${socket.id} disconnected and removed from tracking`);
    } catch (error) {
      console.error('[EXAM] Error handling socket disconnect:', error);
    }
  });
}

module.exports = {
  registerExamEvents,
};
