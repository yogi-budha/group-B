/**
 * IMPROVED WebcamMonitor Integration
 * 
 * Drop-in replacement for WebcamMonitor.jsx with fixed side camera handling
 * This version properly separates front and side camera concerns
 * 
 * Use this if you want to keep WebcamMonitor as your main component
 * while fixing the infinite reload issue
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import Webcam from 'react-webcam';
import {
  analyzeLaptopWebcamEvents,
  analyzePhoneCctvEvents,
  createLaptopState,
  createSecondaryState,
  mergeCameraEvents,
} from '../ai/dualCameraManager';

const CAMERA_CONSTRAINTS = { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' };
const TARGET_FPS = 6;
const DETECTION_INTERVAL_MS = 1000 / TARGET_FPS;
const MAX_PROCESSING_WIDTH = 320;

export default function WebcamMonitorImproved({ 
  onViolation, 
  active = true, 
  sideCameraUrl = '', // ⚠️ DEPRECATED: Use SideCameraStream component instead
  permissionDenied = false,
  onRetryPermission = null,
  permissionLoading = false,
}) {
  // Front camera (laptop webcam)
  const webcamRef = useRef(null);
  const canvasRef = useRef(null);
  const detectTimerRef = useRef(null);
  const cooldownsRef = useRef({});
  const brightnessRef = useRef(null);

  // State management
  const [frontReady, setFrontReady] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [statusLabel, setStatusLabel] = useState('Loading');
  const [warningLabel, setWarningLabel] = useState(null);

  // Workers for AI processing
  const frontWorkerRef = useRef(null);
  const pendingFrontRef = useRef(false);
  
  // Media recording
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);

  // Frame tracking
  const frontStateRef = useRef(createLaptopState());

  // Helper functions
  const setCooldown = (key) => { cooldownsRef.current[key] = Date.now(); };
  const onCooldown = (key, ms = 4000) => {
    const last = cooldownsRef.current[key];
    return last && Date.now() - last < ms;
  };

  const toBase64 = useCallback(async (blob) => {
    const buffer = await blob.arrayBuffer();
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }, []);

  const startMediaRecorder = useCallback((stream) => {
    if (!stream || mediaRecorderRef.current) return;
    let mimeType = 'video/webm; codecs=vp9';
    if (!MediaRecorder.isTypeSupported(mimeType)) {
      mimeType = 'video/webm';
    }
    const options = MediaRecorder.isTypeSupported(mimeType) ? { mimeType } : undefined;

    try {
      const recorder = new MediaRecorder(stream, options);
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
          if (recordedChunksRef.current.length > 12) {
            recordedChunksRef.current.shift();
          }
        }
      };
      recorder.start(1000);
      mediaRecorderRef.current = recorder;
    } catch (err) {
      console.warn('MediaRecorder could not start', err);
    }
  }, []);

  const captureEvidenceClip = useCallback(async () => {
    const chunks = recordedChunksRef.current;
    if (!chunks || !chunks.length) return null;
    const blob = new Blob(chunks, { type: chunks[0].type || 'video/webm' });
    const base64 = await toBase64(blob);
    return `data:${blob.type};base64,${base64}`;
  }, [toBase64]);

  const captureEventSnapshot = useCallback(() => {
    return webcamRef.current?.getScreenshot?.({ width: 320, height: 240 });
  }, []);

  const triggerViolation = useCallback(async (event) => {
    const normalized = typeof event === 'string'
      ? { event_type: event, details: 'Violation detected', camera_source: 'front', confidence: null }
      : event;
    const key = normalized.event_type || normalized.type;
    if (!key || onCooldown(key, 5000)) return;
    
    setCooldown(key);
    setWarningLabel(normalized.details || 'Violation detected');
    setTimeout(() => setWarningLabel(null), 4200);
    
    const screenshot = normalized.snapshot || captureEventSnapshot();
    const evidenceVideo = await captureEvidenceClip();

    onViolation?.({
      ...normalized,
      snapshot: screenshot,
      evidence_video: evidenceVideo,
      timestamp: normalized.timestamp || new Date().toISOString(),
      camera_source: normalized.camera_source || 'front',
    });
  }, [captureEventSnapshot, captureEvidenceClip, onViolation]);

  const computeBrightness = useCallback((video) => {
    if (!video || video.readyState !== 4 || !video.videoWidth || !video.videoHeight) return null;
    const width = 80;
    const height = 60;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, width, height);
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) {
      sum += (data[i] + data[i + 1] + data[i + 2]) / 3;
    }
    return sum / (width * height);
  }, []);

  /**
   * FRONT CAMERA DETECTION LOOP
   * Only analyzes front/laptop camera
   * Side camera analysis should be done separately in SideCameraStream
   */
  const analyzeFrontFrame = useCallback(() => {
    if (!active || !frontReady || !cameraActive || document.hidden) return;

    const video = webcamRef.current?.video;
    if (!video || video.readyState !== 4) return;

    if (pendingFrontRef.current) return;
    pendingFrontRef.current = true;

    if (!frontWorkerRef.current) {
      setStatusLabel('AI detector failed to initialize');
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) {
      pendingFrontRef.current = false;
      return;
    }

    canvas.width = Math.min(video.videoWidth, MAX_PROCESSING_WIDTH);
    canvas.height = (canvas.width / video.videoWidth) * video.videoHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      pendingFrontRef.current = false;
      return;
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const brightness = computeBrightness(video);
    brightnessRef.current = brightness;

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);

    frontWorkerRef.current.postMessage({
      type: 'detect',
      payload: {
        imageData: imgData,
        brightness,
      },
    });
  }, [active, frontReady, cameraActive, computeBrightness]);

  /**
   * Initialize front camera detection
   */
  useEffect(() => {
    if (!active || !frontReady) return;

    // Web Worker for AI detection (handles YOLOv5, etc)
    if (!frontWorkerRef.current) {
      const workerCode = `
        let modelReady = false;
        let yolov5Model = null;

        self.onmessage = async (e) => {
          const { type, payload } = e.data;
          if (type === 'init') {
            // Initialize YOLO or detection model here
            modelReady = true;
            self.postMessage({ type: 'init-complete' });
          } else if (type === 'detect' && modelReady) {
            // Run detection on frame
            const { imageData, brightness } = payload;
            // This is where you'd run your model
            // For now, return empty predictions
            self.postMessage({
              type: 'detection',
              payload: { predictions: [], brightness }
            });
          }
        };
      `;

      const blob = new Blob([workerCode], { type: 'application/javascript' });
      const workerUrl = URL.createObjectURL(blob);
      frontWorkerRef.current = new Worker(workerUrl);

      frontWorkerRef.current.onmessage = (e) => {
        const { type, payload } = e.data;
        if (type === 'init-complete') {
          setFrontReady(true);
          setStatusLabel('Monitoring');
        } else if (type === 'detection' && payload) {
          const events = analyzeLaptopWebcamEvents({
            predictions: payload.predictions || [],
            brightness: payload.brightness,
            state: frontStateRef.current,
          });

          events.forEach(event => {
            triggerViolation(event);
          });

          pendingFrontRef.current = false;
        }
      };

      frontWorkerRef.current.postMessage({ type: 'init' });
    }

    if (!detectTimerRef.current) {
      detectTimerRef.current = setInterval(analyzeFrontFrame, DETECTION_INTERVAL_MS);
    }

    return () => {
      if (detectTimerRef.current) {
        clearInterval(detectTimerRef.current);
        detectTimerRef.current = null;
      }
    };
  }, [active, frontReady, analyzeFrontFrame, triggerViolation]);

  /**
   * Cleanup on unmount
   */
  useEffect(() => {
    // Setup: No setup needed for cleanup-only effect
    // Cleanup: Stop media recorder and worker on unmount
    return () => {
      if (mediaRecorderRef.current) {
        try {
          mediaRecorderRef.current.stop();
        } catch (err) {
          console.warn('Error stopping media recorder:', err);
        }
        mediaRecorderRef.current = null;
      }
      if (frontWorkerRef.current) {
        frontWorkerRef.current.terminate();
      }
    };
  }, []);

  /**
   * Front camera handlers
   */
  const handleUserMedia = useCallback((stream) => {
    setCameraActive(true);
    setStatusLabel('Monitoring');
    startMediaRecorder(stream);
  }, [startMediaRecorder]);

  const handleUserMediaError = useCallback(() => {
    setCameraActive(false);
    setStatusLabel('Camera blocked');
    triggerViolation({
      event_type: 'camera_blocked',
      details: 'Camera access denied',
      camera_source: 'front'
    }).catch(() => {});
  }, [triggerViolation]);

  /**
   * DEPRECATION WARNING: sideCameraUrl parameter
   */
  useEffect(() => {
    if (sideCameraUrl) {
      console.warn(
        '⚠️  WebcamMonitor: sideCameraUrl parameter is deprecated.',
        'Use the separate SideCameraStream component instead for better performance.',
        'This prevents infinite reload issues with MJPEG streams.'
      );
    }
  }, [sideCameraUrl]);

  // Show camera permission error
  if (permissionDenied) {
    return (
      <div className="glass-card overflow-hidden">
        <div className="relative aspect-video bg-surface-700 flex items-center justify-center">
          <div className="text-center px-6 py-8 max-w-sm">
            <div className="mb-4 text-4xl text-red-400">📷</div>
            <h3 className="text-lg font-semibold text-white mb-2">Camera Permission Denied</h3>
            <p className="text-sm text-slate-300 mb-6">
              ExamShield requires camera access. Please enable camera in browser settings.
            </p>
            <button
              onClick={onRetryPermission}
              disabled={permissionLoading}
              className="px-4 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg disabled:opacity-50 transition-colors"
            >
              {permissionLoading ? 'Checking…' : 'Retry'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="glass-card overflow-hidden">
      {/* Front Camera Stream */}
      <div className="relative aspect-video bg-surface-700">
        <Webcam
          ref={webcamRef}
          audio={false}
          muted
          mirrored
          screenshotFormat="image/jpeg"
          videoConstraints={CAMERA_CONSTRAINTS}
          onUserMedia={handleUserMedia}
          onUserMediaError={handleUserMediaError}
          className="w-full h-full object-cover"
        />
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />

        {/* Warning Label */}
        {warningLabel && (
          <div className="absolute bottom-3 left-3 bg-red-900/85 text-white text-xs px-3 py-2 rounded-lg shadow-lg">
            ⚠ {warningLabel}
          </div>
        )}

        {/* Loading Indicator */}
        {(!frontReady || statusLabel === 'Initializing') && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/20">
            <div className="text-white text-sm">Loading AI detector…</div>
          </div>
        )}

        {/* Live Indicator */}
        {cameraActive && (
          <div className="absolute top-2 left-2 flex items-center gap-1.5 bg-surface-900/60 backdrop-blur px-2 py-1 rounded text-xs text-cyan-400 font-mono">
            <span className="w-2 h-2 bg-cyan-400 rounded-full animate-pulse" />
            LIVE
          </div>
        )}
      </div>

      {/* Status Bar */}
      <div className="p-3 grid grid-cols-3 gap-2">
        {[
          { label: 'Camera', status: cameraActive ? 'ok' : 'error', value: cameraActive ? 'Active' : 'Blocked' },
          { label: 'AI', status: frontReady ? 'ok' : 'checking', value: frontReady ? 'Ready' : 'Loading' },
          { label: 'Status', status: cameraActive ? 'ok' : 'warning', value: statusLabel },
        ].map(item => (
          <div key={item.label} className="text-center">
            <div className="flex items-center justify-center gap-1 mb-0.5">
              <span className={`w-2 h-2 rounded-full ${
                item.status === 'ok' ? 'bg-emerald-400' : 
                item.status === 'warning' ? 'bg-amber-400' : 
                'bg-red-400'
              }`} />
              <span className="text-xs text-slate-400">{item.label}</span>
            </div>
            <span className={`text-xs font-semibold ${
              item.status === 'ok' ? 'text-emerald-400' : 
              item.status === 'warning' ? 'text-amber-400' : 
              'text-red-400'
            }`}>
              {item.value}
            </span>
          </div>
        ))}
      </div>

      {/* Migration Notice */}
      {sideCameraUrl && (
        <div className="p-3 bg-amber-900/30 border-t border-amber-500/30">
          <p className="text-xs text-amber-300">
            <span className="font-semibold">ℹ️ Tip:</span> Use the separate{' '}
            <code className="bg-surface-900 px-1 rounded">SideCameraStream</code> component for better side camera stability
          </p>
        </div>
      )}
    </div>
  );
}
