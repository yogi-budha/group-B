/**
 * Front Camera Streaming Service
 * Manages getUserMedia API, frame capture, and backend transmission
 * Maintains stable 10-15 FPS for optimization
 */

export const CAMERA_CONFIG = {
  VIDEO_WIDTH: 640,
  VIDEO_HEIGHT: 480,
  TARGET_FPS: 12, // Maintain 10-15 FPS
  MIN_INTERVAL_MS: 66, // ~15 FPS max
  MAX_INTERVAL_MS: 100, // ~10 FPS min
  CONSTRAINTS: {
    width: { ideal: 640 },
    height: { ideal: 480 },
    facingMode: 'user',
  },
};

class CameraStreamingService {
  constructor() {
    this.stream = null;
    this.videoElement = null;
    this.isStreaming = false;
    this.frameCallbacks = [];
    this.frameTimer = null;
    this.lastFrameTime = 0;
    this.frameCount = 0;
    this.fpsMetrics = { current: 0, average: 0, frames: [] };
  }

  /**
   * Initialize camera stream using getUserMedia
   * @param {HTMLVideoElement} videoElement - Target video element
   * @returns {Promise<MediaStream>}
   */
  async initializeStream(videoElement) {
    if (this.isStreaming) {
      console.warn('Camera stream already initialized');
      return this.stream;
    }

    try {
      // Request camera permission
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: CAMERA_CONFIG.CONSTRAINTS,
        audio: false,
      });

      this.videoElement = videoElement;
      this.videoElement.srcObject = this.stream;

      // Wait for video to be ready
      return new Promise((resolve, reject) => {
        const onCanPlay = () => {
          this.videoElement.removeEventListener('canplay', onCanPlay);
          this.isStreaming = true;
          console.log('Camera stream initialized successfully');
          resolve(this.stream);
        };

        this.videoElement.addEventListener('canplay', onCanPlay, { once: true });

        // Timeout after 5 seconds
        setTimeout(() => {
          reject(new Error('Camera stream timeout - video did not load'));
        }, 5000);
      });
    } catch (err) {
      console.error('Camera initialization failed:', err);
      this.stopStream();
      throw err;
    }
  }

  /**
   * Start capturing frames at stable FPS
   * @param {Function} onFrame - Callback with frame data
   * @param {number} targetFps - Target frames per second (default: 12)
   */
  startFrameCapture(onFrame, targetFps = CAMERA_CONFIG.TARGET_FPS) {
    if (!this.isStreaming || !this.videoElement) {
      console.error('Stream not initialized');
      return;
    }

    if (typeof onFrame !== 'function') {
      console.error('onFrame callback must be a function');
      return;
    }

    // Register frame callback
    if (!this.frameCallbacks.includes(onFrame)) {
      this.frameCallbacks.push(onFrame);
    }

    if (this.frameTimer) {
      return; // Already capturing
    }

    const frameInterval = 1000 / targetFps;
    this.lastFrameTime = performance.now();

    const captureFrame = () => {
      if (!this.isStreaming) return;

      const now = performance.now();
      const elapsed = now - this.lastFrameTime;

      if (elapsed >= frameInterval) {
        // Capture frame
        const frameData = this._captureFrame();
        if (frameData) {
          // Call all registered callbacks
          this.frameCallbacks.forEach(callback => {
            try {
              callback(frameData);
            } catch (err) {
              console.error('Frame callback error:', err);
            }
          });

          // Update FPS metrics
          this._updateFpsMetrics(now);
        }

        this.lastFrameTime = now;
      }

      // Schedule next frame with adaptive timing
      const nextDelay = Math.max(frameInterval - elapsed, 0);
      this.frameTimer = requestAnimationFrame(captureFrame);
    };

    this.frameTimer = requestAnimationFrame(captureFrame);
  }

  /**
   * Stop frame capture
   */
  stopFrameCapture() {
    if (this.frameTimer) {
      cancelAnimationFrame(this.frameTimer);
      this.frameTimer = null;
    }
  }

  /**
   * Register frame callback (supports multiple handlers)
   * @param {Function} callback - Called with frame data
   */
  onFrame(callback) {
    if (typeof callback === 'function' && !this.frameCallbacks.includes(callback)) {
      this.frameCallbacks.push(callback);
    }
  }

  /**
   * Unregister frame callback
   * @param {Function} callback - Callback to remove
   */
  offFrame(callback) {
    const index = this.frameCallbacks.indexOf(callback);
    if (index > -1) {
      this.frameCallbacks.splice(index, 1);
    }
  }

  /**
   * Get current video stream
   * @returns {MediaStream|null}
   */
  getStream() {
    return this.stream;
  }

  /**
   * Get video element
   * @returns {HTMLVideoElement|null}
   */
  getVideoElement() {
    return this.videoElement;
  }

  /**
   * Check if stream is active
   * @returns {boolean}
   */
  isActive() {
    return this.isStreaming && this.stream && this.videoElement;
  }

  /**
   * Get video dimensions
   * @returns {Object} { width, height }
   */
  getVideoDimensions() {
    if (!this.videoElement) return { width: 0, height: 0 };
    return {
      width: this.videoElement.videoWidth,
      height: this.videoElement.videoHeight,
    };
  }

  /**
   * Capture frame from video element
   * @private
   * @returns {Object|null} Frame data with canvas, bitmap, etc.
   */
  _captureFrame() {
    if (!this.videoElement || this.videoElement.readyState !== 4) {
      return null;
    }

    const canvas = document.createElement('canvas');
    canvas.width = this.videoElement.videoWidth;
    canvas.height = this.videoElement.videoHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(this.videoElement, 0, 0);

    return {
      canvas,
      timestamp: Date.now(),
      frameNumber: this.frameCount++,
      dimensions: {
        width: canvas.width,
        height: canvas.height,
      },
      getImageData: () => ctx.getImageData(0, 0, canvas.width, canvas.height),
      getDataURL: (type = 'image/jpeg', quality = 0.8) => {
        return canvas.toDataURL(type, quality);
      },
      getBlob: (type = 'image/jpeg', quality = 0.8) => {
        return new Promise(resolve => {
          canvas.toBlob(resolve, type, quality);
        });
      },
    };
  }

  /**
   * Update FPS metrics
   * @private
   */
  _updateFpsMetrics(now) {
    if (this.fpsMetrics.frames.length === 0) {
      this.fpsMetrics.frames.push(now);
      return;
    }

    const lastFrameTime = this.fpsMetrics.frames[this.fpsMetrics.frames.length - 1];
    const deltaMs = now - lastFrameTime;

    if (deltaMs > 0) {
      this.fpsMetrics.current = Math.round(1000 / deltaMs);
    }

    this.fpsMetrics.frames.push(now);

    // Keep last 60 frames for average calculation
    if (this.fpsMetrics.frames.length > 60) {
      this.fpsMetrics.frames.shift();
    }

    if (this.fpsMetrics.frames.length > 1) {
      const totalTime = this.fpsMetrics.frames[this.fpsMetrics.frames.length - 1] - this.fpsMetrics.frames[0];
      this.fpsMetrics.average = Math.round((this.fpsMetrics.frames.length - 1) / (totalTime / 1000));
    }
  }

  /**
   * Get FPS metrics
   * @returns {Object} { current, average }
   */
  getFpsMetrics() {
    return {
      current: this.fpsMetrics.current,
      average: this.fpsMetrics.average,
    };
  }

  /**
   * Stop stream and cleanup
   */
  stopStream() {
    this.stopFrameCapture();

    if (this.stream) {
      this.stream.getTracks().forEach(track => {
        track.stop();
      });
      this.stream = null;
    }

    if (this.videoElement) {
      this.videoElement.srcObject = null;
    }

    this.isStreaming = false;
    this.frameCallbacks = [];
    this.fpsMetrics = { current: 0, average: 0, frames: [] };
    console.log('Camera stream stopped');
  }

  /**
   * Take snapshot from current stream
   * @returns {Promise<string>} Data URL
   */
  async takeSnapshot() {
    if (!this.isStreaming) {
      throw new Error('Stream not active');
    }

    const canvas = document.createElement('canvas');
    canvas.width = this.videoElement.videoWidth;
    canvas.height = this.videoElement.videoHeight;

    const ctx = canvas.getContext('2d');
    ctx.drawImage(this.videoElement, 0, 0);

    return canvas.toDataURL('image/jpeg', 0.9);
  }
}

// Export singleton instance
export const cameraStream = new CameraStreamingService();

export default CameraStreamingService;
