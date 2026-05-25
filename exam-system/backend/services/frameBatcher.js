/**
 * FrameBatcher
 * Collects frames in small batches and sends them to the detection model.
 * Supports per-student, per-camera batching.
 */

class FrameBatcher {
  /**
   * @param {Object} options
   * @param {number} options.batchSize - Number of frames per batch
   * @param {number} options.maxWaitMs - Max wait time before sending batch (ms)
   * @param {function} options.onBatch - Callback to process a batch: (frames, meta) => Promise
   */
  constructor({ batchSize = 5, maxWaitMs = 500, onBatch }) {
    this.batchSize = batchSize;
    this.maxWaitMs = maxWaitMs;
    this.onBatch = onBatch;
    // Map: key = studentId:camera_source, value = { frames: [], timer: null }
    this.queues = new Map();
  }

  /**
   * Add a frame to the batcher
   * @param {Object} frame - { studentId, camera_source, ... }
   */
  addFrame(frame) {
    const { studentId, camera_source } = frame;
    if (!studentId || !camera_source) return;
    const key = `${studentId}:${camera_source}`;
    if (!this.queues.has(key)) {
      this.queues.set(key, { frames: [], timer: null });
    }
    const queue = this.queues.get(key);
    queue.frames.push(frame);
    if (queue.frames.length >= this.batchSize) {
      this._flush(key);
    } else if (!queue.timer) {
      queue.timer = setTimeout(() => this._flush(key), this.maxWaitMs);
    }
  }

  /**
   * Flush a batch (send to detection model)
   */
  async _flush(key) {
    const queue = this.queues.get(key);
    if (!queue || queue.frames.length === 0) return;
    const frames = queue.frames;
    queue.frames = [];
    if (queue.timer) {
      clearTimeout(queue.timer);
      queue.timer = null;
    }
    // Call detection model
    await this.onBatch(frames, { key });
  }
}

module.exports = FrameBatcher;
