import io from 'socket.io-client';
import { getSocketUrl, logNetworkConfig } from '../config/networkConfig';

/**
 * ==================================================================================
 * CENTRALIZED SOCKET.IO SERVICE
 * ==================================================================================
 * 
 * Purpose:
 *   - Prevent duplicate Socket.IO connections (singleton pattern)
 *   - Manage connection lifecycle and reconnection automatically
 *   - Provide centralized event listener management
 *   - Handle authentication and room management
 *   - Track connection state and provide status information
 * 
 * Why this matters:
 *   - Multiple socket instances cause memory leaks and message duplication
 *   - Centralized service ensures all components share same connection
 *   - Automatic reconnection prevents "ghost" disconnected states
 *   - Easier debugging with centralized logging
 * 
 * Usage:
 *   import { socketService } from '@/services/socketService';
 *   socketService.connect(token);
 *   socketService.emit('join-exam', { examId, userId });
 *   socketService.on('new-violation', handleViolation);
 *   socketService.off('new-violation', handleViolation);  // Clean up
 * 
 * ==================================================================================
 */

class SocketService {
  constructor() {
    this.socket = null;
    this.isConnected = false;
    this.isConnecting = false;
    this.token = null;
    this.userId = null;
    
    // Listeners registry: { eventName: Set<callback> }
    // Allows multiple listeners per event and easy cleanup
    this.listeners = new Map();
    
    // Rooms registry: Set of joined rooms for tracking
    this.rooms = new Set();
    
    // Reconnection tracking
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.lastConnectionTime = null;
    
    // State change callbacks for UI updates
    this.connectionStateCallbacks = new Set();
    
    // Bind methods to preserve 'this' context
    this.connect = this.connect.bind(this);
    this.disconnect = this.disconnect.bind(this);
    this.emit = this.emit.bind(this);
    this.on = this.on.bind(this);
    this.off = this.off.bind(this);
  }

  /**
   * Initialize Socket.IO connection (singleton pattern)
   * Only connects if not already connected/connecting
   * 
   * @param {string} token - Authentication token
   * @param {string} userId - Current user ID
   * @returns {Promise<Socket>} - Connected socket instance
   */
  async connect(token, userId) {
    // Prevent duplicate connection attempts
    if (this.isConnected || this.isConnecting) {
      console.log('[SOCKET] Already connected or connecting');
      return this.socket;
    }

    this.isConnecting = true;
    this.token = token;
    this.userId = userId;

    try {
      // Get socket server URL from environment or dynamic configuration
      const socketUrl = getSocketUrl();
      logNetworkConfig();

      console.log('[SOCKET] Connecting to', socketUrl);

      // Create socket connection with optimized configuration
      this.socket = io(socketUrl, {
        auth: { token },                    // Pass token for authentication
        reconnection: true,                 // Enable automatic reconnection
        reconnectionDelay: 1000,            // Wait 1s before first reconnect
        reconnectionDelayMax: 5000,         // Max wait 5s between attempts
        reconnectionAttempts: this.maxReconnectAttempts,  // Try 5 times
        transports: ['websocket'],          // Use websocket only (faster than polling)
        forceNew: false,                    // Reuse connection if available
      });

      // Setup connection event handlers
      this.setupConnectionHandlers();

      // Wait for successful connection (with timeout)
      await this.waitForConnection(10000);  // 10 second timeout

      this.isConnecting = false;
      return this.socket;

    } catch (error) {
      this.isConnecting = false;
      console.error('[SOCKET] Connection failed:', error);
      this.notifyConnectionStateChange('error');
      throw error;
    }
  }

  /**
   * Setup all connection lifecycle handlers
   * These handlers manage reconnection, cleanup, and state tracking
   */
  setupConnectionHandlers() {
    // ===== CONNECTION ESTABLISHED =====
    this.socket.on('connect', () => {
      this.isConnected = true;
      this.isConnecting = false;
      this.reconnectAttempts = 0;
      this.lastConnectionTime = Date.now();

      console.log('[SOCKET] Connected:', this.socket.id);
      this.notifyConnectionStateChange('connected');

      // Emit auth event to verify token on server
      this.emit('authenticate', { userId: this.userId, token: this.token });
    });

    // ===== CONNECTION LOST (but will auto-reconnect) =====
    this.socket.on('disconnect', () => {
      this.isConnected = false;
      console.log('[SOCKET] Disconnected');
      this.notifyConnectionStateChange('disconnected');
    });

    // ===== RECONNECTION ATTEMPT =====
    this.socket.on('connect_error', (error) => {
      this.isConnecting = false;
      this.reconnectAttempts++;
      console.warn(`[SOCKET] Connection error (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts}):`, error.message);
      this.notifyConnectionStateChange('error');
    });

    // ===== RECONNECTION SUCCESSFUL =====
    this.socket.on('reconnect', () => {
      this.isConnected = true;
      this.reconnectAttempts = 0;
      console.log('[SOCKET] Reconnected');
      this.notifyConnectionStateChange('reconnected');

      // Re-join all rooms after reconnection
      this.rejoinRooms();

      // Emit event to notify components about reconnection
      this.emit('socket-reconnected', { 
        socketId: this.socket.id,
        timestamp: new Date().toISOString()
      });
    });

    // ===== RECONNECTION FAILED =====
    this.socket.on('reconnect_failed', () => {
      console.error('[SOCKET] Reconnection failed after', this.maxReconnectAttempts, 'attempts');
      this.notifyConnectionStateChange('reconnect_failed');
    });
  }

  /**
   * Wait for socket to establish connection
   * Returns immediately if already connected, otherwise waits with timeout
   * 
   * @param {number} timeout - Max time to wait in milliseconds
   * @returns {Promise<void>}
   */
  waitForConnection(timeout = 10000) {
    return new Promise((resolve, reject) => {
      if (this.isConnected) {
        resolve();
        return;
      }

      const timer = setTimeout(() => {
        this.socket.off('connect', handleConnect);
        reject(new Error('Connection timeout'));
      }, timeout);

      const handleConnect = () => {
        clearTimeout(timer);
        this.socket.off('connect', handleConnect);
        resolve();
      };

      this.socket.on('connect', handleConnect);
    });
  }

  /**
   * Emit an event to the server
   * 
   * @param {string} eventName - Event name to emit
   * @param {any} data - Event data
   * @param {Function} callback - Optional acknowledgment callback
   */
  emit(eventName, data, callback) {
    if (!this.isConnected) {
      console.warn(`[SOCKET] Not connected, queueing event: ${eventName}`);
      // In a production app, you might queue this and send after reconnection
      return;
    }

    console.log('[SOCKET] Emit:', eventName, data);
    this.socket.emit(eventName, data, callback);
  }

  /**
   * Register a listener for socket events
   * Supports multiple listeners per event
   * 
   * @param {string} eventName - Event name to listen for
   * @param {Function} callback - Callback function to invoke
   * @returns {Function} - Cleanup function to remove listener
   */
  on(eventName, callback) {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }

    const callbacks = this.listeners.get(eventName);
    callbacks.add(callback);

    // Setup actual socket listener if first callback for this event
    if (callbacks.size === 1) {
      this.socket.on(eventName, (data) => {
        // Call all registered callbacks for this event
        callbacks.forEach(cb => {
          try {
            cb(data);
          } catch (error) {
            console.error(`[SOCKET] Error in listener for ${eventName}:`, error);
          }
        });
      });
    }

    // Return cleanup function
    return () => this.off(eventName, callback);
  }

  /**
   * Remove a listener for socket events
   * 
   * @param {string} eventName - Event name
   * @param {Function} callback - Callback to remove
   */
  off(eventName, callback) {
    if (!this.listeners.has(eventName)) return;

    const callbacks = this.listeners.get(eventName);
    // If a specific callback was provided, remove only that one
    if (typeof callback === 'function') {
      callbacks.delete(callback);

      // Remove socket listener if no more callbacks
      if (callbacks.size === 0) {
        this.socket.off(eventName);
        this.listeners.delete(eventName);
      }
    } else {
      // No callback provided -> remove all listeners for this event
      this.socket.off(eventName);
      this.listeners.delete(eventName);
    }
  }

  /**
   * Join a Socket.IO room
   * Rooms allow broadcasting events to multiple connected clients
   * 
   * @param {string} roomName - Room name (e.g., 'exam-123', 'user-456')
   */
  joinRoom(roomName) {
    if (!this.isConnected) {
      console.warn('[SOCKET] Not connected, cannot join room:', roomName);
      return;
    }

    this.rooms.add(roomName);
    this.emit('join-room', { room: roomName });
    console.log('[SOCKET] Joined room:', roomName);
  }

  /**
   * Leave a Socket.IO room
   * 
   * @param {string} roomName - Room name to leave
   */
  leaveRoom(roomName) {
    if (!this.isConnected) {
      console.warn('[SOCKET] Not connected, cannot leave room:', roomName);
      return;
    }

    this.rooms.delete(roomName);
    this.emit('leave-room', { room: roomName });
    console.log('[SOCKET] Left room:', roomName);
  }

  /**
   * Re-join all previously joined rooms
   * Called automatically after reconnection
   */
  rejoinRooms() {
    console.log('[SOCKET] Rejoining', this.rooms.size, 'rooms after reconnection');
    this.rooms.forEach(room => {
      this.emit('join-room', { room });
    });
  }

  /**
   * Get current connection status
   * 
   * @returns {string} - 'connected', 'disconnected', 'connecting', 'error'
   */
  getStatus() {
    if (this.isConnecting) return 'connecting';
    if (this.isConnected) return 'connected';
    return 'disconnected';
  }

  /**
   * Get socket ID (unique identifier for this connection)
   * 
   * @returns {string|null}
   */
  getSocketId() {
    return this.socket?.id || null;
  }

  /**
   * Get list of currently joined rooms
   * 
   * @returns {string[]}
   */
  getJoinedRooms() {
    return Array.from(this.rooms);
  }

  /**
   * Check if connected
   * 
   * @returns {boolean}
   */
  isSocketConnected() {
    return this.isConnected;
  }

  /**
   * Register a callback for connection state changes
   * Useful for components that need to react to connection changes
   * 
   * @param {Function} callback - Callback(state: 'connected'|'disconnected'|'reconnected'|'error')
   * @returns {Function} - Cleanup function
   */
  onConnectionStateChange(callback) {
    this.connectionStateCallbacks.add(callback);
    return () => this.connectionStateCallbacks.delete(callback);
  }

  /**
   * Notify all registered callbacks about connection state change
   * 
   * @param {string} state - New connection state
   */
  notifyConnectionStateChange(state) {
    console.log('[SOCKET] State change:', state);
    this.connectionStateCallbacks.forEach(callback => {
      try {
        callback(state);
      } catch (error) {
        console.error('[SOCKET] Error in state change callback:', error);
      }
    });
  }

  /**
   * Gracefully disconnect from server
   * Cleans up all listeners and rooms
   */
  disconnect() {
    if (!this.socket) {
      console.log('[SOCKET] Not connected');
      return;
    }

    console.log('[SOCKET] Disconnecting');

    // Clear all listeners
    this.listeners.clear();
    this.rooms.clear();
    this.connectionStateCallbacks.clear();

    // Disconnect socket
    this.socket.disconnect();
    this.socket = null;
    this.isConnected = false;
    this.isConnecting = false;
    this.token = null;
    this.userId = null;

    console.log('[SOCKET] Disconnected and cleaned up');
  }

  /**
   * Get diagnostics information for debugging
   * 
   * @returns {Object}
   */
  getDiagnostics() {
    return {
      isConnected: this.isConnected,
      isConnecting: this.isConnecting,
      socketId: this.getSocketId(),
      status: this.getStatus(),
      joinedRooms: this.getJoinedRooms(),
      activeListeners: Object.fromEntries(
        Array.from(this.listeners).map(([event, callbacks]) => [event, callbacks.size])
      ),
      reconnectAttempts: this.reconnectAttempts,
      maxReconnectAttempts: this.maxReconnectAttempts,
      lastConnectionTime: this.lastConnectionTime,
      uptime: this.lastConnectionTime ? Date.now() - this.lastConnectionTime : null,
    };
  }

  /**
   * Join an exam room (student or teacher)
   * Wraps join-exam event with proper parameters
   * 
   * @param {string} examId - Exam ID
   * @param {string} userId - User ID
   * @param {string} role - User role ('student', 'teacher', 'admin')
   * @param {string} sessionId - Optional exam session ID
   * @returns {void}
   */
  joinExam(examId, userId, role = 'student', sessionId = null) {
    if (!examId || !userId) {
      console.warn('[SOCKET] joinExam: missing examId or userId');
      return;
    }

    const roomName = `exam-${examId}`;
    
    // Track in local rooms set
    this.rooms.add(roomName);

    // Emit join-exam event to server
    this.emit('join-exam', {
      examId,
      userId,
      role,
      sessionId,
      timestamp: new Date().toISOString(),
    });

    console.log(`[SOCKET] Requested to join exam ${examId} as ${role}`);
  }

  /**
   * Leave an exam room
   * Wraps leave-exam event with proper parameters
   * 
   * @param {string} examId - Exam ID to leave
   * @param {string} userId - User ID
   * @param {string} role - User role
   * @returns {void}
   */
  leaveExam(examId, userId, role = 'student') {
    if (!examId) {
      console.warn('[SOCKET] leaveExam: missing examId');
      return;
    }

    const roomName = `exam-${examId}`;
    
    // Remove from local rooms tracking
    this.rooms.delete(roomName);

    // Emit leave-exam event to server
    this.emit('leave-exam', {
      examId,
      userId,
      role,
      timestamp: new Date().toISOString(),
    });

    console.log(`[SOCKET] Requested to leave exam ${examId}`);
  }

  /**
   * Listen for exam events (participant joined, exam started, etc.)
   * Convenience method for subscribing to exam-related socket events
   * 
   * @param {string} eventName - Event name ('participant-connected', 'exam-started', etc.)
   * @param {Function} callback - Handler function
   * @returns {Function} - Cleanup function to unsubscribe
   */
  onExamEvent(eventName, callback) {
    return this.on(eventName, callback);
  }

  /**
   * Emit exam event to server
   * Convenience method for exam-related emits
   * 
   * @param {string} eventName - Event name ('exam-started', 'exam-ended', etc.)
   * @param {Object} data - Event data
   * @returns {void}
   */
  emitExamEvent(eventName, data) {
    this.emit(eventName, {
      ...data,
      timestamp: data.timestamp || new Date().toISOString(),
    });
  }
}

// Export singleton instance
export const socketService = new SocketService();

export default socketService;
