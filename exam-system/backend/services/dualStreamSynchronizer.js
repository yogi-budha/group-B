/**
 * DualStreamSynchronizer
 * Processes and synchronizes front and side camera streams for a student session.
 * - Tags each frame with camera_source
 * - Processes both streams in parallel
 * - Merges detection outputs into a single event stream
 * - Prevents race conditions using per-student queues
 */


const EventEmitter = require('events');
const FrameBatcher = require('./frameBatcher');


class DualStreamSynchronizer extends EventEmitter {
  constructor() {
    super();
    // Use FrameBatcher for both front and side camera streams
    this.batcher = new FrameBatcher({
      batchSize: 6, // can be tuned (5-10)
      maxWaitMs: 400, // ~0.4s for near real-time
      onBatch: this._processBatch.bind(this),
    });
  }

  /**
   * Add a frame to the synchronizer (will be batched)
   * @param {Object} frame - { studentId, camera_source, timestamp, ... }
   */
  addFrame(frame) {
    this.batcher.addFrame(frame);
  }

  /**
   * Process a batch of frames (send to detection model)
   * @param {Array} frames
   * @param {Object} meta
   */
  async _processBatch(frames, meta) {
    if (!frames || frames.length === 0) return;
    // Tag all frames with camera_source (already present)
    // TODO: Replace with actual detection model call
    // Simulate detection for each frame in batch
    const detectionResults = await Promise.all(frames.map(async (frame) => {
      // Simulate detection output
      return {
        event_type: 'frame_received',
        details: 'Frame processed (batched)',
        confidence: 1.0,
        ...frame,
      };
    }));
    // Emit merged detection events (can be merged further if needed)

    for (const detection of detectionResults) {
      this.emit('event', detection);
      // Real-time cheating event emission
      if (this._isCheatingEvent(detection)) {
        // Emit only the required fields for cheating events
        this.emit('cheating', {
          event_type: detection.event_type,
          confidence: detection.confidence,
          camera_source: detection.camera_source,
          timestamp: detection.timestamp,
          studentId: detection.studentId,
          examId: detection.examId,
        });
      }
    }
  }

  /**
   * Determine if a detection result is a cheating event
   * (Replace this logic with your actual cheating event types)
   */
  _isCheatingEvent(detection) {
    // Example: treat any event_type except 'frame_received' as cheating
    return detection.event_type && detection.event_type !== 'frame_received';
  }

  /**
   * Listen for merged detection events
   */
  onEvent(callback) {
    this.on('event', callback);
  }
}

module.exports = DualStreamSynchronizer;
