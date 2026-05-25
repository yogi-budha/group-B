/**
 * Unified Monitoring Controller (ExamShield Orchestrator)
 * - Manages front and side camera streams
 * - Handles AI detection pipeline
 * - Triggers event system
 * - Controls start/stop lifecycle
 */

const DualStreamSynchronizer = require('../services/dualStreamSynchronizer');

class MonitoringController {
  constructor() {
    this.dualStreamSync = new DualStreamSynchronizer();
    this.activeSessions = new Map(); // sessionId -> { examId, studentId, status }
    this._setupEventHandlers();
  }

  /**
   * Start monitoring for a session
   */
  startSession({ sessionId, examId, studentId }) {
    this.activeSessions.set(sessionId, {
      examId,
      studentId,
      status: 'active',
      startedAt: Date.now(),
    });
    // Optionally: notify event system
    this._triggerEvent('monitoring-started', { sessionId, examId, studentId });
  }

  /**
   * Stop monitoring for a session
   */
  stopSession(sessionId) {
    const session = this.activeSessions.get(sessionId);
    if (session) {
      session.status = 'stopped';
      session.stoppedAt = Date.now();
      this._triggerEvent('monitoring-stopped', { sessionId, ...session });
      this.activeSessions.delete(sessionId);
    }
  }

  /**
   * Pause monitoring for a session
   */
  pauseSession(sessionId) {
    const session = this.activeSessions.get(sessionId);
    if (session && session.status === 'active') {
      session.status = 'paused';
      session.pausedAt = Date.now();
      this._triggerEvent('monitoring-paused', { sessionId, ...session });
    }
  }

  /**
   * Resume monitoring for a session
   */
  resumeSession(sessionId) {
    const session = this.activeSessions.get(sessionId);
    if (session && session.status === 'paused') {
      session.status = 'active';
      session.resumedAt = Date.now();
      this._triggerEvent('monitoring-resumed', { sessionId, ...session });
    }
  }

  /**
   * Add a frame (from front or side camera)
   */
  addFrame(frame) {
    this.dualStreamSync.addFrame(frame);
  }

  /**
   * Setup event handlers for AI detection and event system
   */
  _setupEventHandlers() {
    this.dualStreamSync.onEvent((event) => {
      // Trigger event system for all detections
      this._triggerEvent('detection', event);
      // If cheating detected, trigger cheating event
      if (this.dualStreamSync._isCheatingEvent(event)) {
        this._triggerEvent('cheating', event);
      }
    });
  }

  /**
   * Trigger event system (to be connected to WebSocket, logging, etc.)
   */
  _triggerEvent(type, payload) {
    // Placeholder: integrate with your event bus, WebSocket, or logger
    // Example: this.eventBus.emit(type, payload);
    // For now, just log
    console.log(`[ExamShield Event] ${type}:`, payload);
  }
}

module.exports = new MonitoringController();
