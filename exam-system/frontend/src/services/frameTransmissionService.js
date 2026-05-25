/**
 * Frame Capture and Backend Transmission Service
 * Sends camera frames to backend for server-side processing and storage
 * Maintains queue-based transmission with rate limiting
 */

import axios from 'axios';
import { getApiUrl } from '../config/networkConfig';

const API_URL = process.env.REACT_APP_API_URL || getApiUrl();

export const FRAME_TRANSMISSION_CONFIG = {
  BATCH_SIZE: 1, // Send frames individually
  QUEUE_MAX_SIZE: 10, // Max frames in queue
  SEND_INTERVAL_MS: 500, // Send frames every 500ms (~2 FPS to backend)
  COMPRESSION_QUALITY: 0.6, // JPEG quality for transmission
  COMPRESSION_WIDTH: 320, // Resize to 320px for transmission
  TIMEOUT_MS: 5000, // Request timeout
  RETRY_ATTEMPTS: 1, // Retry failed sends
};

class FrameTransmissionService {
  constructor() {
    this.frameQueue = [];
    this.isTransmitting = false;
    this.transmissionTimer = null;
    this.stats = {
      framesCaptured: 0,
      framesSent: 0,
      framesFailed: 0,
      averageLatencyMs: 0,
      latencies: [],
    };
    this.sessionId = null;
    this.examId = null;
  }

  /**
   * Initialize transmission service
   * @param {string} sessionId - Exam session ID
   * @param {string} examId - Exam ID
   */
  initialize(sessionId, examId) {
    this.sessionId = sessionId;
    this.examId = examId;
    console.log('Frame transmission service initialized', { sessionId, examId });
  }

  /**
   * Queue frame for transmission
   * @param {Object} frameData - Frame data from CameraStreamingService
   * @param {Object} metadata - Additional metadata
   */
  queueFrame(frameData, metadata = {}) {
    if (!this.sessionId || !this.examId) {
      console.warn('Transmission service not initialized');
      return;
    }

    // Check queue size
    if (this.frameQueue.length >= FRAME_TRANSMISSION_CONFIG.QUEUE_MAX_SIZE) {
      // Remove oldest frame
      this.frameQueue.shift();
    }

    this.frameQueue.push({
      frameData,
      metadata,
      timestamp: Date.now(),
      attempts: 0,
    });

    this.stats.framesCaptured++;

    // Start transmission if not already running
    if (!this.transmissionTimer) {
      this._startTransmission();
    }
  }

  /**
   * Start transmission loop
   * @private
   */
  _startTransmission() {
    if (this.transmissionTimer) return;

    const transmit = async () => {
      if (this.frameQueue.length === 0) {
        // Stop if queue is empty
        this.transmissionTimer = null;
        return;
      }

      await this._processQueue();

      // Schedule next transmission
      this.transmissionTimer = setTimeout(transmit, FRAME_TRANSMISSION_CONFIG.SEND_INTERVAL_MS);
    };

    transmit();
  }

  /**
   * Process and send queued frames
   * @private
   */
  async _processQueue() {
    if (this.isTransmitting || this.frameQueue.length === 0) return;

    this.isTransmitting = true;

    try {
      const framesToSend = this.frameQueue.splice(
        0,
        FRAME_TRANSMISSION_CONFIG.BATCH_SIZE
      );

      for (const frame of framesToSend) {
        await this._sendFrame(frame);
      }
    } catch (err) {
      console.error('Queue processing error:', err);
    } finally {
      this.isTransmitting = false;
    }
  }

  /**
   * Send single frame to backend
   * @private
   */
  async _sendFrame(frameItem) {
    const { frameData, metadata, timestamp, attempts } = frameItem;

    if (attempts >= FRAME_TRANSMISSION_CONFIG.RETRY_ATTEMPTS) {
      this.stats.framesFailed++;
      console.warn('Frame transmission failed after retries');
      return;
    }

    try {
      const startTime = Date.now();

      // Compress frame
      const compressedFrame = await this._compressFrame(frameData);

      // Send to backend
      await axios.post(
        `${API_URL}/proctoring/frame`,
        {
          sessionId: this.sessionId,
          examId: this.examId,
          frame: compressedFrame,
          timestamp,
          dimensions: frameData.dimensions,
          metadata,
        },
        {
          timeout: FRAME_TRANSMISSION_CONFIG.TIMEOUT_MS,
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`,
            'Content-Type': 'application/json',
          },
        }
      );

      const latency = Date.now() - startTime;
      this._updateLatencyMetrics(latency);
      this.stats.framesSent++;
    } catch (err) {
      console.warn('Frame transmission error:', err.message);

      // Retry
      frameItem.attempts++;
      this.frameQueue.unshift(frameItem);
    }
  }

  /**
   * Compress frame for transmission
   * @private
   */
  async _compressFrame(frameData) {
    try {
      // Get current dimensions
      const { width, height } = frameData.dimensions;

      // Calculate new dimensions maintaining aspect ratio
      const scale = Math.min(
        1,
        FRAME_TRANSMISSION_CONFIG.COMPRESSION_WIDTH / width
      );
      const newWidth = Math.round(width * scale);
      const newHeight = Math.round(height * scale);

      // Create compressed canvas
      const canvas = document.createElement('canvas');
      canvas.width = newWidth;
      canvas.height = newHeight;

      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'medium';
      ctx.drawImage(frameData.canvas, 0, 0, newWidth, newHeight);

      // Get JPEG data URL
      return canvas.toDataURL('image/jpeg', FRAME_TRANSMISSION_CONFIG.COMPRESSION_QUALITY);
    } catch (err) {
      console.error('Frame compression error:', err);
      // Fallback to sending original
      return frameData.getDataURL('image/jpeg', FRAME_TRANSMISSION_CONFIG.COMPRESSION_QUALITY);
    }
  }

  /**
   * Update latency metrics
   * @private
   */
  _updateLatencyMetrics(latency) {
    this.stats.latencies.push(latency);

    // Keep last 100 latencies
    if (this.stats.latencies.length > 100) {
      this.stats.latencies.shift();
    }

    const sum = this.stats.latencies.reduce((a, b) => a + b, 0);
    this.stats.averageLatencyMs = Math.round(sum / this.stats.latencies.length);
  }

  /**
   * Get transmission statistics
   * @returns {Object} Statistics object
   */
  getStats() {
    return {
      ...this.stats,
      queueSize: this.frameQueue.length,
      isTransmitting: this.isTransmitting,
    };
  }

  /**
   * Clear frame queue
   */
  clearQueue() {
    this.frameQueue = [];
  }

  /**
   * Stop transmission service
   */
  stop() {
    if (this.transmissionTimer) {
      clearTimeout(this.transmissionTimer);
      this.transmissionTimer = null;
    }

    this.isTransmitting = false;
    this.frameQueue = [];
    console.log('Frame transmission service stopped', this.stats);
  }

  /**
   * Get queue status
   * @returns {Object} Queue status
   */
  getQueueStatus() {
    return {
      size: this.frameQueue.length,
      maxSize: FRAME_TRANSMISSION_CONFIG.QUEUE_MAX_SIZE,
      percentage: Math.round((this.frameQueue.length / FRAME_TRANSMISSION_CONFIG.QUEUE_MAX_SIZE) * 100),
    };
  }
}

// Export singleton
export const frameTransmission = new FrameTransmissionService();

export default FrameTransmissionService;
