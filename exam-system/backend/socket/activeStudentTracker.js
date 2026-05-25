/**
 * ==================================================================================
 * ACTIVE STUDENT TRACKER - In-Memory Student Activity Manager
 * ==================================================================================
 * 
 * Purpose:
 *   - Track active students across all exams
 *   - Maintain student-exam-socket relationships
 *   - Provide real-time status updates
 *   - Broadcast participant changes to monitoring teachers
 * 
 * Data Structure:
 *   {
 *     'exam-123': [
 *       { studentId: 'user-456', socketId: 'abc123', joinedAt: timestamp, status: 'active' },
 *       { studentId: 'user-789', socketId: 'xyz789', joinedAt: timestamp, status: 'active' }
 *     ]
 *   }
 * 
 * Usage in server.js:
 *   const studentTracker = require('./socket/activeStudentTracker');
 *   studentTracker.addStudent(examId, studentId, socketId);
 *   studentTracker.removeStudent(examId, studentId);
 *   const students = studentTracker.getActiveStudents(examId);
 * 
 * ==================================================================================
 */

class ActiveStudentTracker {
  constructor() {
    // Structure: { 'exam-123': [{ studentId, socketId, joinedAt, status, role }, ...] }
    this.examStudents = new Map();
    
    // Structure: { 'socket-abc123': { examId, studentId, role } }
    // Used for quick lookup when socket disconnects
    this.socketMap = new Map();
  }

  /**
   * Add a student to exam tracking
   * @param {string} examId - Exam ID
   * @param {string} studentId - Student ID
   * @param {string} socketId - Socket ID
   * @param {string} role - User role (student, teacher, admin)
   * @returns {Object} - Student record
   */
  addStudent(examId, studentId, socketId, role = 'student') {
    if (!examId || !studentId || !socketId) {
      console.warn('[TRACKER] Invalid parameters for addStudent');
      return null;
    }

    // Create exam entry if doesn't exist
    if (!this.examStudents.has(examId)) {
      this.examStudents.set(examId, []);
    }

    const studentRecord = {
      studentId,
      socketId,
      joinedAt: new Date().toISOString(),
      status: 'active',
      role,
    };

    // Add student to exam
    const students = this.examStudents.get(examId);
    students.push(studentRecord);

    // Map socket to exam/student for quick lookup
    this.socketMap.set(socketId, {
      examId,
      studentId,
      role,
    });

    console.log(`[TRACKER] Added ${role} ${studentId} to exam ${examId}`);
    return studentRecord;
  }

  /**
   * Remove a student from exam tracking
   * @param {string} examId - Exam ID
   * @param {string} studentId - Student ID
   * @returns {Object|null} - Removed student record or null
   */
  removeStudent(examId, studentId) {
    if (!examId || !studentId) {
      console.warn('[TRACKER] Invalid parameters for removeStudent');
      return null;
    }

    if (!this.examStudents.has(examId)) {
      return null;
    }

    const students = this.examStudents.get(examId);
    const index = students.findIndex(s => s.studentId === studentId);

    if (index === -1) {
      return null;
    }

    const removedStudent = students[index];

    // Remove from socket map
    this.socketMap.delete(removedStudent.socketId);

    // Remove from exam students
    students.splice(index, 1);

    // Clean up empty exam entries
    if (students.length === 0) {
      this.examStudents.delete(examId);
    }

    console.log(`[TRACKER] Removed ${removedStudent.role} ${studentId} from exam ${examId}`);
    return removedStudent;
  }

  /**
   * Remove student by socket ID
   * Used when socket disconnects and we need quick lookup
   * @param {string} socketId - Socket ID
   * @returns {Object|null} - Removed student info
   */
  removeBySocket(socketId) {
    if (!this.socketMap.has(socketId)) {
      return null;
    }

    const { examId, studentId } = this.socketMap.get(socketId);
    return this.removeStudent(examId, studentId);
  }

  /**
   * Get all active students in an exam
   * @param {string} examId - Exam ID
   * @returns {Array} - Array of student records
   */
  getActiveStudents(examId) {
    if (!this.examStudents.has(examId)) {
      return [];
    }

    return this.examStudents.get(examId).map(student => ({
      ...student,
      durationMs: Date.now() - new Date(student.joinedAt).getTime(),
    }));
  }

  /**
   * Get active students count in an exam
   * @param {string} examId - Exam ID
   * @returns {number} - Count of active students
   */
  getActiveStudentCount(examId) {
    return this.getActiveStudents(examId).length;
  }

  /**
   * Mark student as offline (without removing)
   * Useful for detecting idle/disconnected but not fully left
   * @param {string} examId - Exam ID
   * @param {string} studentId - Student ID
   * @returns {boolean} - Success
   */
  markStudentOffline(examId, studentId) {
    if (!this.examStudents.has(examId)) {
      return false;
    }

    const students = this.examStudents.get(examId);
    const student = students.find(s => s.studentId === studentId);

    if (!student) {
      return false;
    }

    student.status = 'offline';
    student.offlineAt = new Date().toISOString();
    console.log(`[TRACKER] Marked ${studentId} as offline in exam ${examId}`);
    return true;
  }

  /**
   * Mark student as online
   * @param {string} examId - Exam ID
   * @param {string} studentId - Student ID
   * @returns {boolean} - Success
   */
  markStudentOnline(examId, studentId) {
    if (!this.examStudents.has(examId)) {
      return false;
    }

    const students = this.examStudents.get(examId);
    const student = students.find(s => s.studentId === studentId);

    if (!student) {
      return false;
    }

    student.status = 'active';
    delete student.offlineAt;
    console.log(`[TRACKER] Marked ${studentId} as online in exam ${examId}`);
    return true;
  }

  /**
   * Get student info by socket ID
   * @param {string} socketId - Socket ID
   * @returns {Object|null} - Student info or null
   */
  getBySocketId(socketId) {
    return this.socketMap.get(socketId) || null;
  }

  /**
   * Get all exams with active students
   * @returns {Array} - Array of { examId, studentCount, students }
   */
  getAllActiveExams() {
    return Array.from(this.examStudents.entries()).map(([examId, students]) => ({
      examId,
      studentCount: students.length,
      students,
    }));
  }

  /**
   * Clear all tracking data (for testing or cleanup)
   */
  clear() {
    this.examStudents.clear();
    this.socketMap.clear();
    console.log('[TRACKER] All tracking data cleared');
  }

  /**
   * Get diagnostics information
   * @returns {Object} - Tracker stats
   */
  getDiagnostics() {
    const exams = Array.from(this.examStudents.entries());
    const totalStudents = exams.reduce((sum, [_, students]) => sum + students.length, 0);

    return {
      activeExams: exams.length,
      totalActiveStudents: totalStudents,
      exams: exams.map(([examId, students]) => ({
        examId,
        studentCount: students.length,
        students: students.map(s => ({
          studentId: s.studentId,
          role: s.role,
          status: s.status,
          durationMs: Date.now() - new Date(s.joinedAt).getTime(),
        })),
      })),
      totalSocketMappings: this.socketMap.size,
    };
  }
}

// Export singleton instance
const tracker = new ActiveStudentTracker();

module.exports = {
  addStudent: (examId, studentId, socketId, role) => tracker.addStudent(examId, studentId, socketId, role),
  removeStudent: (examId, studentId) => tracker.removeStudent(examId, studentId),
  removeBySocket: (socketId) => tracker.removeBySocket(socketId),
  getActiveStudents: (examId) => tracker.getActiveStudents(examId),
  getActiveStudentCount: (examId) => tracker.getActiveStudentCount(examId),
  markStudentOffline: (examId, studentId) => tracker.markStudentOffline(examId, studentId),
  markStudentOnline: (examId, studentId) => tracker.markStudentOnline(examId, studentId),
  getBySocketId: (socketId) => tracker.getBySocketId(socketId),
  getAllActiveExams: () => tracker.getAllActiveExams(),
  clear: () => tracker.clear(),
  getDiagnostics: () => tracker.getDiagnostics(),
};
