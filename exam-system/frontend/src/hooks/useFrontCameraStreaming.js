/**
 * React Hook for Front Camera Streaming
 * Manages stream lifecycle, frame capture, and transmission
 */

import { useEffect, useRef, useState, useCallback } from 'react';
import { cameraStream, CAMERA_CONFIG } from '../services/cameraStreamingService';
import { frameTransmission } from '../services/frameTransmissionService';

export const useFrontCameraStreaming = (options = {}) => {
  const {
    enabled = true,
    targetFps = CAMERA_CONFIG.TARGET_FPS,
    sendToBackend = false,
    sessionId = null,
    examId = null,
    onFrameCapture = null,
    onError = null,
    onStreamReady = null,
  } = options;

  const videoRef = useRef(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamError, setStreamError] = useState(null);
  const [fps, setFps] = useState({ current: 0, average: 0 });
  const [stats, setStats] = useState(null);
  const fpsUpdateRef = useRef(null);

  /**
   * Initialize camera stream
   */
  const initializeStream = useCallback(async () => {
    if (!enabled || !videoRef.current) return;

    try {
      setStreamError(null);

      // Initialize camera stream
      await cameraStream.initializeStream(videoRef.current);

      // Initialize backend transmission if enabled
      if (sendToBackend && sessionId && examId) {
        frameTransmission.initialize(sessionId, examId);
      }

      // Start frame capture
      cameraStream.startFrameCapture((frameData) => {
        // Call user callback
        if (onFrameCapture) {
          try {
            onFrameCapture(frameData);
          } catch (err) {
            console.error('Frame capture callback error:', err);
          }
        }

        // Send to backend if enabled
        if (sendToBackend) {
          frameTransmission.queueFrame(frameData, {
            source: 'front-camera',
            capturedAt: new Date().toISOString(),
          });
        }
      }, targetFps);

      setIsStreaming(true);

      // Call ready callback
      if (onStreamReady) {
        onStreamReady({
          stream: cameraStream.getStream(),
          video: videoRef.current,
          dimensions: cameraStream.getVideoDimensions(),
        });
      }

      // Start FPS metrics update
      fpsUpdateRef.current = setInterval(() => {
        const metrics = cameraStream.getFpsMetrics();
        setFps(metrics);

        if (sendToBackend) {
          const transmissionStats = frameTransmission.getStats();
          setStats(transmissionStats);
        }
      }, 500);
    } catch (err) {
      const errorMsg = err?.message || 'Failed to initialize camera stream';
      console.error('Stream initialization error:', errorMsg);
      setStreamError(errorMsg);
      setIsStreaming(false);

      if (onError) {
        onError(err);
      }
    }
  }, [enabled, sendToBackend, sessionId, examId, onFrameCapture, onStreamReady, targetFps]);

  /**
   * Stop camera stream
   */
  const stopStream = useCallback(() => {
    if (fpsUpdateRef.current) {
      clearInterval(fpsUpdateRef.current);
    }

    cameraStream.stopStream();
    frameTransmission.stop();
    setIsStreaming(false);
    setStats(null);
  }, []);

  /**
   * Pause frame capture
   */
  const pauseCapture = useCallback(() => {
    cameraStream.stopFrameCapture();
  }, []);

  /**
   * Resume frame capture
   */
  const resumeCapture = useCallback(() => {
    if (isStreaming) {
      cameraStream.startFrameCapture((frameData) => {
        if (onFrameCapture) {
          try {
            onFrameCapture(frameData);
          } catch (err) {
            console.error('Frame capture callback error:', err);
          }
        }

        if (sendToBackend) {
          frameTransmission.queueFrame(frameData, {
            source: 'front-camera',
            capturedAt: new Date().toISOString(),
          });
        }
      }, targetFps);
    }
  }, [isStreaming, targetFps, sendToBackend, onFrameCapture]);

  /**
   * Take snapshot
   */
  const takeSnapshot = useCallback(async () => {
    if (!isStreaming) {
      throw new Error('Stream not active');
    }
    return cameraStream.takeSnapshot();
  }, [isStreaming]);

  /**
   * Get stream info
   */
  const getStreamInfo = useCallback(() => {
    if (!isStreaming) return null;

    return {
      active: cameraStream.isActive(),
      dimensions: cameraStream.getVideoDimensions(),
      stream: cameraStream.getStream(),
      metrics: {
        fps,
        transmission: stats,
      },
    };
  }, [isStreaming, fps, stats]);

  /**
   * Initialize on mount
   */
  useEffect(() => {
    if (enabled) {
      initializeStream();
    }

    return () => {
      stopStream();
    };
  }, [enabled]);

  /**
   * Update backend transmission when sessionId/examId changes
   */
  useEffect(() => {
    if (sendToBackend && sessionId && examId && isStreaming) {
      frameTransmission.initialize(sessionId, examId);
    }
  }, [sessionId, examId, sendToBackend, isStreaming]);

  return {
    videoRef,
    isStreaming,
    streamError,
    fps,
    stats,
    initializeStream,
    stopStream,
    pauseCapture,
    resumeCapture,
    takeSnapshot,
    getStreamInfo,
  };
};

export default useFrontCameraStreaming;
