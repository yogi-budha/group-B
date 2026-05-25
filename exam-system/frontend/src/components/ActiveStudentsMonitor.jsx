/**
 * ==================================================================================
 * ACTIVE STUDENTS MONITOR - Real-Time Student Tracking Component
 * ==================================================================================
 * 
 * Purpose:
 *   - Display active students in real-time for teacher dashboards
 *   - Show online/offline status with join times and duration
 *   - Update in real-time when students join/leave exam
 *   - No page refresh needed - Socket.IO based updates
 * 
 * Features:
 *   - Live participant counter with status badge
 *   - Sorted by role (teachers first), then by join time
 *   - Shows: Student name/ID, join time, duration online
 *   - Visual indicators for online/offline status
 *   - Permission-based visibility (teachers see full list, students see anonymized)
 * 
 * Props:
 *   @param {string} examId - Exam ID to track
 *   @param {string} role - Current user role ('student', 'teacher', 'admin')
 *   @param {boolean} compact - Show compact view (badge only) vs full list
 *   @param {string} className - Additional CSS classes
 * 
 * Usage:
 *   <ActiveStudentsMonitor examId={exam.id} role={userRole} />
 *   <ActiveStudentsMonitor examId={exam.id} role="teacher" compact={false} />
 * 
 * Socket Events:
 *   Listens:
 *     - active-students-updated: Updates when students join/leave
 *   Emits:
 *     - get-active-students: Request current student list on mount
 * 
 * ==================================================================================
 */

import React, { useState, useEffect, useCallback } from 'react';
import socketService from '../services/socketService';

const ActiveStudentsMonitor = ({
  examId,
  role = 'student',
  compact = false,
  className = '',
}) => {
  const [activeStudents, setActiveStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  /**
   * Format duration from milliseconds to readable string
   */
  const formatDuration = (joinedAt) => {
    if (!joinedAt) return '0m';
    
    const now = new Date();
    const joined = new Date(joinedAt);
    const diffMs = now - joined;
    
    const minutes = Math.floor(diffMs / 60000);
    const seconds = Math.floor((diffMs % 60000) / 1000);
    
    if (minutes > 0) {
      return `${minutes}m ${seconds}s`;
    }
    return `${seconds}s`;
  };

  /**
   * Format timestamp to readable time
   */
  const formatTime = (timestamp) => {
    if (!timestamp) return 'N/A';
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  /**
   * Fetch active students list
   */
  const fetchActiveStudents = useCallback(() => {
    if (!examId) {
      setError('No exam ID provided');
      setLoading(false);
      return;
    }

    // Emit request to backend with callback
    socketService.emit('get-active-students', { examId }, (response) => {
      if (response.error) {
        setError(response.error);
        setLoading(false);
        return;
      }

      if (response.students) {
        // Sort: teachers first, then by join time
        const sorted = [...response.students].sort((a, b) => {
          if (a.role === 'teacher' && b.role !== 'teacher') return -1;
          if (a.role !== 'teacher' && b.role === 'teacher') return 1;
          return new Date(a.joinedAt) - new Date(b.joinedAt);
        });
        setActiveStudents(sorted);
      }

      setLoading(false);
      setError(null);
    });
  }, [examId]);

  /**
   * Listen for active-students-updated events
   */
  const handleStudentsUpdated = useCallback((data) => {
    if (data.examId === examId && data.students) {
      const sorted = [...data.students].sort((a, b) => {
        if (a.role === 'teacher' && b.role !== 'teacher') return -1;
        if (a.role !== 'teacher' && b.role === 'teacher') return 1;
        return new Date(a.joinedAt) - new Date(b.joinedAt);
      });
      setActiveStudents(sorted);
    }
  }, [examId]);

  /**
   * Initialize: fetch students and set up listeners
   */
  useEffect(() => {
    setLoading(true);
    fetchActiveStudents();

    // Listen for real-time updates
    socketService.on('active-students-updated', handleStudentsUpdated);

    // Cleanup: don't need to remove listener explicitly (handled by socketService)
  }, [examId, fetchActiveStudents, handleStudentsUpdated]);

  // Show teacher/admin full list, students see limited/anonymized
  const shouldShow = role === 'teacher' || role === 'admin';
  const displayStudents = shouldShow ? activeStudents : activeStudents.filter(s => s.role !== 'student');

  /**
   * Compact View - Just the badge with count
   */
  if (compact) {
    return (
      <div
        className={`inline-flex items-center gap-2 px-3 py-1 bg-gray-100 text-gray-800 rounded-full text-sm font-medium ${className}`}
        title={`${displayStudents.length} active participant${displayStudents.length !== 1 ? 's' : ''}`}
      >
        <div className="w-2 h-2 bg-green-600 rounded-full"></div>
        <span>{displayStudents.length} Online</span>
      </div>
    );
  }

  /**
   * Full List View
   */
  return (
    <div className={`w-full max-w-md bg-white rounded-lg p-4 ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-800">Active Participants</h3>
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 bg-green-600 rounded-full"></div>
          <span className="text-sm font-medium text-gray-600">{displayStudents.length}</span>
        </div>
      </div>

      {/* Loading State */}
      {loading && (
        <div className="flex justify-center items-center py-8 text-gray-600">
          <div>Loading...</div>
        </div>
      )}

      {/* Error State */}
      {error && !loading && (
        <div className="bg-red-50 border border-red-200 rounded-md p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && displayStudents.length === 0 && (
        <div className="text-center py-8 text-gray-500">
          <p className="text-sm">No active participants</p>
        </div>
      )}

      {/* Students List */}
      {!loading && !error && displayStudents.length > 0 && (
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {displayStudents.map((student, idx) => (
            <div
              key={`${student.examId}-${student.studentId}-${idx}`}
              className="flex items-center justify-between p-2 bg-gray-50 rounded-md hover:bg-gray-100 transition-colors"
            >
              {/* Student Info */}
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  {/* Status Indicator */}
                  <div
                    className={`w-2 h-2 rounded-full ${
                      student.status === 'active'
                        ? 'bg-green-600'
                          : 'bg-gray-400'
                    }`}
                  ></div>

                  {/* Name/ID */}
                  <div className="flex-1">
                    <p className="text-sm font-medium text-gray-800">
                      {student.studentId}
                    </p>
                    <p className="text-xs text-gray-500">
                      {student.role.charAt(0).toUpperCase() + student.role.slice(1)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Time Info */}
              <div className="text-right">
                <p className="text-xs text-gray-600 font-mono">
                  {formatTime(student.joinedAt)}
                </p>
                <p className="text-xs text-gray-500">
                  {formatDuration(student.joinedAt)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Footer Info */}
      <div className="mt-4 pt-3 border-t border-gray-200 text-xs text-gray-500 text-center">
        Last updated: {new Date().toLocaleTimeString()}
      </div>
    </div>
  );
};

export default ActiveStudentsMonitor;
