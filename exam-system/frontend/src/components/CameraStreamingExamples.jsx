/**
 * REFERENCE EXAMPLE: Front Camera Streaming Integration
 * Shows different ways to use the camera streaming module in your components
 */

// ============================================================
// Example 1: Minimal Setup - Local AI Detection Only
// ============================================================
// This is the simplest setup using WebcamMonitor (already in use)
// No backend transmission, local Web Worker processing

import React from 'react';
import WebcamMonitor from '../components/WebcamMonitor';

function ExamPageMinimal() {
  const handleViolation = (event) => {
    console.log('Violation detected:', event);
  };

  return (
    <WebcamMonitor
      onViolation={handleViolation}
      active={true}
      sideCameraUrl=""
    />
  );
}

// ============================================================
// Example 2: Using Custom Streaming Hook
// ============================================================
// Direct control over camera stream with local frame processing

import { useFrontCameraStreaming } from '../hooks/useFrontCameraStreaming';

function ExamPageWithStreaming() {
  const {
    videoRef,
    isStreaming,
    streamError,
    fps,
    initializeStream,
    stopStream,
    takeSnapshot,
  } = useFrontCameraStreaming({
    enabled: true,
    targetFps: 12,
    onFrameCapture: (frameData) => {
      // Process frame locally (e.g., send to Web Worker)
      console.log('Frame captured:', frameData);
    },
    onError: (err) => {
      console.error('Stream error:', err);
    },
  });

  return (
    <div>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{ width: '100%' }}
      />
      {isStreaming && <p>FPS: {fps.current} (avg: {fps.average})</p>}
      {streamError && <p style={{ color: 'red' }}>Error: {streamError}</p>}
      <button onClick={takeSnapshot}>Take Snapshot</button>
    </div>
  );
}

// ============================================================
// Example 3: Backend Frame Transmission
// ============================================================
// Send frames to backend for server-side processing + storage

import { useFrontCameraStreaming } from '../hooks/useFrontCameraStreaming';

function ExamPageWithBackendStreaming() {
  const [sessionId, setSessionId] = React.useState(null);
  const [examId, setExamId] = React.useState(null);

  const {
    videoRef,
    isStreaming,
    stats,
    fps,
  } = useFrontCameraStreaming({
    enabled: true,
    targetFps: 12,
    sendToBackend: true,     // Enable backend transmission
    sessionId,               // Required for backend sending
    examId,                  // Required for backend sending
    onFrameCapture: (frameData) => {
      // Local processing in addition to backend sending
    },
  });

  // Render transmission stats
  return (
    <div>
      <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%' }} />
      
      <div style={{ marginTop: '1rem', fontSize: '0.875rem', color: '#999' }}>
        <p>Local FPS: {fps.current}</p>
        {stats && (
          <>
            <p>Frames Sent: {stats.framesSent}</p>
            <p>Queue: {stats.queueSize}/{10}</p>
            <p>Latency: {stats.averageLatencyMs}ms</p>
          </>
        )}
      </div>
    </div>
  );
}

// ============================================================
// Example 4: Advanced - Direct Service Usage
// ============================================================
// Direct control using the service classes (for advanced use)

import { cameraStream, CAMERA_CONFIG } from '../services/cameraStreamingService';
import { frameTransmission, FRAME_TRANSMISSION_CONFIG } from '../services/frameTransmissionService';

async function advancedStreamingExample() {
  const videoElement = document.getElementById('camera-feed');

  // Initialize stream
  const stream = await cameraStream.initializeStream(videoElement);

  // Register multiple frame handlers
  cameraStream.onFrame((frameData) => {
    console.log('Frame 1 handler:', frameData);
  });

  cameraStream.onFrame((frameData) => {
    console.log('Frame 2 handler:', frameData);
  });

  // Start frame capture at custom FPS
  cameraStream.startFrameCapture((frameData) => {
    // Send to backend
    frameTransmission.queueFrame(frameData, {
      source: 'primary-camera',
      quality: 'high',
    });
  }, 10); // 10 FPS

  // Get metrics
  setInterval(() => {
    const metrics = cameraStream.getFpsMetrics();
    console.log('FPS:', metrics);

    const stats = frameTransmission.getStats();
    console.log('Transmission stats:', stats);
  }, 1000);

  // Cleanup when done
  // cameraStream.stopStream();
  // frameTransmission.stop();
}

// ============================================================
// Example 5: Multi-Handler Streaming
// ============================================================
// Process frames through different pipelines

import { cameraStream } from '../services/cameraStreamingService';

function multiHandlerExample() {
  const handleAIDetection = (frameData) => {
    // Send to Web Worker for object detection
    aiWorker.postMessage({
      type: 'detect',
      frame: frameData.canvas,
    });
  };

  const handleTracking = (frameData) => {
    // Send to tracking system
    trackingSystem.addFrame(frameData);
  };

  const handleRecording = (frameData) => {
    // Send to video recorder
    videoRecorder.addFrame(frameData);
  };

  // Register all handlers
  cameraStream.onFrame(handleAIDetection);
  cameraStream.onFrame(handleTracking);
  cameraStream.onFrame(handleRecording);

  // Start capture - all handlers will be called for each frame
  cameraStream.startFrameCapture((frameData) => {
    // This is called first, then all registered handlers
  }, 12);
}

// ============================================================
// Example 6: Conditional Streaming with Pause/Resume
// ============================================================
// Control streaming based on application state

function conditionalStreamingExample() {
  const {
    videoRef,
    isStreaming,
    pauseCapture,
    resumeCapture,
    stopStream,
  } = useFrontCameraStreaming({
    enabled: true,
    targetFps: 12,
  });

  const handlePageVisibility = () => {
    if (document.hidden) {
      pauseCapture();  // Stop capturing when tab is inactive
    } else {
      resumeCapture(); // Resume when tab becomes active
    }
  };

  React.useEffect(() => {
    document.addEventListener('visibilitychange', handlePageVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handlePageVisibility);
      stopStream();
    };
  }, []);

  return <video ref={videoRef} autoPlay playsInline muted />;
}

// ============================================================
// Integration Notes
// ============================================================

/*
1. WebcamMonitor vs Direct Hook:
   - Use WebcamMonitor for complete proctoring solution (already integrated)
   - Use useFrontCameraStreaming for custom frame processing

2. Backend Transmission:
   - Only send frames when sessionId and examId are available
   - Backend transmission is ~2 fps (configurable via FRAME_TRANSMISSION_CONFIG)
   - Frames are compressed to 320px width, 60% JPEG quality
   - Automatic retry with 1 attempt by default

3. FPS Management:
   - Local capture: 12 fps (configurable 10-15)
   - Backend send: ~2 fps (500ms interval)
   - Both use adaptive timing based on processing time
   - Metrics updated every 1 second

4. Memory Management:
   - Frame queue max size: 10 frames (prevents memory overflow)
   - Old frames are dropped if queue fills up
   - Frames are garbage collected after processing
   - Stop stream on component unmount to cleanup

5. Error Handling:
   - Check streamError state for permission/hardware issues
   - Implement fallback UI if stream fails
   - Use onError callback for error logging
   - Permission errors show retry button to user

6. Performance Optimization:
   - Use frame downsampling for heavy processing
   - Pause capture during tab inactivity
   - Limit backend transmission rate
   - Reuse canvas elements instead of creating new ones
*/

export {
  ExamPageMinimal,
  ExamPageWithStreaming,
  ExamPageWithBackendStreaming,
  advancedStreamingExample,
  multiHandlerExample,
  conditionalStreamingExample,
};
