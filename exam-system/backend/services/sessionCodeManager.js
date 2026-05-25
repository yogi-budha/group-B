/**
 * Session Code Management Utility
 * Generates and validates unique session codes for phone camera authentication
 */

const SESSION_CODE_CONFIG = {
  CODE_LENGTH: 6,
  CODE_EXPIRY_MS: 30 * 60 * 1000, // 30 minutes
  ALLOWED_ATTEMPTS: 5,
};

class SessionCodeManager {
  constructor() {
    this.sessions = new Map();
  }

  /**
   * Generate unique session code
   * Format: 3 letters + 3 numbers (e.g., ABC123)
   */
  generateCode() {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const numbers = '0123456789';

    let code = '';
    // Generate 3 random letters
    for (let i = 0; i < 3; i++) {
      code += letters.charAt(Math.floor(Math.random() * letters.length));
    }
    // Generate 3 random numbers
    for (let i = 0; i < 3; i++) {
      code += numbers.charAt(Math.floor(Math.random() * numbers.length));
    }

    return code;
  }

  /**
   * Create new session
   * @param {string} sessionId - Exam session ID
   * @param {string} examId - Exam ID
   * @param {string} studentId - Student ID
   * @returns {Object} Session info with code
   */
  createSession(sessionId, examId, studentId) {
    let code;
    let attempts = 0;
    const maxAttempts = 100;

    // Generate unique code
    do {
      code = this.generateCode();
      attempts++;
    } while (this.sessions.has(code) && attempts < maxAttempts);

    if (attempts >= maxAttempts) {
      throw new Error('Failed to generate unique session code');
    }

    const session = {
      code,
      sessionId,
      examId,
      studentId,
      createdAt: Date.now(),
      expiresAt: Date.now() + SESSION_CODE_CONFIG.CODE_EXPIRY_MS,
      isActive: true,
      failedAttempts: 0,
      connectedAt: null,
    };

    this.sessions.set(code, session);

    return {
      code,
      expiresIn: SESSION_CODE_CONFIG.CODE_EXPIRY_MS / 1000,
      expiresAt: new Date(session.expiresAt).toISOString(),
    };
  }

  /**
   * Validate and authenticate session code
   * @param {string} code - Session code to validate
   * @returns {Object|null} Session if valid, null if invalid
   */
  validateCode(code) {
    const session = this.sessions.get(code?.toUpperCase());

    if (!session) {
      return null;
    }

    // Check if expired
    if (Date.now() > session.expiresAt) {
      this.sessions.delete(code);
      return null;
    }

    // Check if too many failed attempts
    if (session.failedAttempts >= SESSION_CODE_CONFIG.ALLOWED_ATTEMPTS) {
      this.sessions.delete(code);
      return null;
    }

    // Mark as connected
    if (!session.connectedAt) {
      session.connectedAt = Date.now();
    }

    return session;
  }

  /**
   * Record failed authentication attempt
   * @param {string} code - Session code
   */
  recordFailedAttempt(code) {
    const session = this.sessions.get(code?.toUpperCase());
    if (session) {
      session.failedAttempts++;

      // Auto-delete after too many attempts
      if (session.failedAttempts >= SESSION_CODE_CONFIG.ALLOWED_ATTEMPTS) {
        this.sessions.delete(code);
      }
    }
  }

  /**
   * Get session info
   * @param {string} code - Session code
   * @returns {Object|null}
   */
  getSession(code) {
    return this.sessions.get(code?.toUpperCase()) || null;
  }

  /**
   * Close session (phone disconnects)
   * @param {string} code - Session code
   */
  closeSession(code) {
    const session = this.sessions.get(code?.toUpperCase());
    if (session) {
      session.isActive = false;
      // Keep for 5 minutes then auto-delete
      setTimeout(() => {
        this.sessions.delete(code);
      }, 5 * 60 * 1000);
    }
  }

  /**
   * Revoke session (exam ends)
   * @param {string} code - Session code
   */
  revokeSession(code) {
    this.sessions.delete(code?.toUpperCase());
  }

  /**
   * Cleanup expired sessions
   */
  cleanupExpired() {
    const now = Date.now();
    for (const [code, session] of this.sessions.entries()) {
      if (now > session.expiresAt) {
        this.sessions.delete(code);
      }
    }
  }

  /**
   * Get session count
   */
  getSessionCount() {
    return this.sessions.size;
  }
}

// Export singleton and config
module.exports = {
  sessionCodeManager: new SessionCodeManager(),
  SESSION_CODE_CONFIG,
  SessionCodeManager,
};
