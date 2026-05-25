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
const MIN_DETECTION_INTERVAL_MS = 120;
const MAX_DETECTION_INTERVAL_MS = 500;
const DETECTION_INTERVAL_MS = 1000 / TARGET_FPS;
const MAX_PROCESSING_WIDTH = 320;

export default function WebcamMonitor({ 
  onViolation, 
  active = true, 
  sideCameraUrl = '',
  permissionDenied = false,
  onRetryPermission = null,
  permissionLoading = false,
}) {
  const webcamRef = useRef(null);
  const sideVideoRef = useRef(null);
  const canvasRef = useRef(null);
  const sideCanvasRef = useRef(null);
  const detectTimerRef = useRef(null);
  const sideDetectTimerRef = useRef(null);
  const cooldownsRef = useRef({});
  const brightnessRef = useRef(null);

  const [frontReady, setFrontReady] = useState(false);
  const [sideReady, setSideReady] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [statusLabel, setStatusLabel] = useState('Loading');
  const [warningLabel, setWarningLabel] = useState(null);
  const [sideActive, setSideActive] = useState(false);

  const frontWorkerRef = useRef(null);
  const sideWorkerRef = useRef(null);
  const pendingFrontRef = useRef(false);
  const pendingSideRef = useRef(false);
  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);

  // Frame tracking
  const sideStateRef = useRef(createSecondaryState());
  const frontStateRef = useRef(createLaptopState());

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

  const captureEventSnapshot = useCallback((normalized) => {
    if (normalized.camera_source === 'side') {
      const video = sideVideoRef.current;
      if (video && video.readyState === 4 && video.videoWidth && video.videoHeight) {
        const canvas = document.createElement('canvas');
        canvas.width = 320;
        canvas.height = Math.round((video.videoHeight / video.videoWidth) * 320);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          return canvas.toDataURL('image/jpeg', 0.75);
        }
      }
    }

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
    const screenshot = normalized.snapshot || captureEventSnapshot(normalized);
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
    const imageData = ctx.getImageData(0, 0, width, height);
    const pixels = imageData.data;
    let sum = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      sum += pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114;
    }
    return sum / (pixels.length / 4);
  }, []);

  const drawBoxes = useCallback((predictions) => {
    const video = webcamRef.current?.video;
    const canvas = canvasRef.current;
    if (!video || !canvas || !predictions) return;

    const ctx = canvas.getContext('2d');
    const width = video.videoWidth;
    const height = video.videoHeight;
    canvas.width = width;
    canvas.height = height;

    ctx.clearRect(0, 0, width, height);
    predictions.forEach(pred => {
      if (pred.score < 0.6) return;
      const [x, y, w, h] = pred.bbox;
      const isPerson = pred.class === 'person';
      ctx.strokeStyle = isPerson ? 'rgba(56, 189, 248, 0.85)' : 'rgba(248, 113, 113, 0.85)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);

      const label = `${pred.class} ${(pred.score * 100).toFixed(0)}%`;
      ctx.font = '14px ui-sans-serif, system-ui';
      const textWidth = ctx.measureText(label).width + 10;
      const textHeight = 18;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.fillRect(x - 1, y - textHeight - 6, textWidth, textHeight + 4);
      ctx.fillStyle = '#fff';
      ctx.fillText(label, x + 4, y - 8);
    });
  }, []);

  const drawBoxesSide = useCallback((predictions) => {
    const video = sideVideoRef.current;
    const canvas = sideCanvasRef.current;
    if (!canvas || !predictions || !video) return;

    const ctx = canvas.getContext('2d');
    const width = video.videoWidth || canvas.width || 640;
    const height = video.videoHeight || canvas.height || 480;
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);

    predictions.forEach(pred => {
      if (pred.score < 0.6) return;
      const [x, y, w, h] = pred.bbox;
      const isPerson = pred.class === 'person';
      ctx.strokeStyle = isPerson ? 'rgba(56, 189, 248, 0.85)' : 'rgba(248, 113, 113, 0.85)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);

      const label = `${pred.class} ${(pred.score * 100).toFixed(0)}%`;
      ctx.font = '14px ui-sans-serif, system-ui';
      const textWidth = ctx.measureText(label).width + 10;
      const textHeight = 18;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.fillRect(x - 1, y - textHeight - 6, textWidth, textHeight + 4);
      ctx.fillStyle = '#fff';
      ctx.fillText(label, x + 4, y - 8);
    });
  }, []);

  const analyzeFrame = useCallback(async () => {
    if (!active || !frontReady || document.hidden) return;
    const webCam = webcamRef.current;
    const video = webCam?.video;
    if (!video || video.readyState !== 4) return;
    if (pendingFrontRef.current) return;

    brightnessRef.current = computeBrightness(video);
    pendingFrontRef.current = true;

    try {
      const targetHeight = Math.round((video.videoHeight / video.videoWidth) * MAX_PROCESSING_WIDTH);
      let bitmap;
      try {
        bitmap = await createImageBitmap(video, { resizeWidth: MAX_PROCESSING_WIDTH, resizeHeight: targetHeight, resizeQuality: 'medium' });
      } catch {
        bitmap = await createImageBitmap(video);
      }
      frontWorkerRef.current.postMessage({ type: 'detect', imageBitmap: bitmap, meta: { source: 'front' } }, [bitmap]);
    } catch (err) {
      pendingFrontRef.current = false;
      console.warn('Frame capture failed', err);
    }
  }, [active, frontReady, computeBrightness]);

  const analyzeSideFrame = useCallback(async () => {
    if (!active || !sideReady || !sideCameraUrl || document.hidden) return;
    const video = sideVideoRef.current;
    if (!video || video.readyState !== 4) return;
    if (pendingSideRef.current) return;

    try {
      const targetHeight = Math.round((video.videoHeight / video.videoWidth) * MAX_PROCESSING_WIDTH);
      let bitmap;
      try {
        bitmap = await createImageBitmap(video, { resizeWidth: MAX_PROCESSING_WIDTH, resizeHeight: targetHeight, resizeQuality: 'medium' });
      } catch {
        bitmap = await createImageBitmap(video);
      }
      pendingSideRef.current = true;
      sideWorkerRef.current.postMessage({ type: 'detect', imageBitmap: bitmap, meta: { source: 'side' } }, [bitmap]);
    } catch (err) {
      pendingSideRef.current = false;
      console.warn('Side frame capture failed', err);
    }
  }, [active, sideReady, sideCameraUrl]);

  const dispatchMergedEvents = useCallback((frontEvents, sideEvents) => {
    const merged = mergeCameraEvents(frontEvents, sideEvents);
    merged.forEach(triggerViolation);
  }, [triggerViolation]);

  useEffect(() => {
    const initWorker = (setReady, sourceName, onResult) => {
      const worker = new Worker('/detectorWorker.js');
      worker.onmessage = (ev) => {
        const msg = ev.data;
        if (!msg) return;
        if (msg.type === 'ready') {
          setReady(true);
          return;
        }
        if (msg.type === 'error') {
          console.warn('Worker error', msg.message);
          return;
        }
        if (msg.type === 'result') {
          onResult(msg.predictions || []);
        }
      };
      worker.postMessage({ type: 'init' });
      return worker;
    };

    const frontWorker = initWorker(setFrontReady, 'front', (preds) => {
      drawBoxes(preds);
      const brightness = brightnessRef.current;
      const videoWidth = webcamRef.current?.video?.videoWidth || 640;
      const videoHeight = webcamRef.current?.video?.videoHeight || 480;
      const frontEvents = analyzeLaptopWebcamEvents({
        predictions: preds,
        brightness,
        state: frontStateRef.current,
        videoWidth,
        videoHeight,
        cameraSource: 'front',
      });
      dispatchMergedEvents(frontEvents, []);
      pendingFrontRef.current = false;
    });

    const sideWorker = initWorker(setSideReady, 'side', (preds) => {
      drawBoxesSide(preds);
      const videoWidth = sideVideoRef.current?.videoWidth || 640;
      const videoHeight = sideVideoRef.current?.videoHeight || 480;
      const sideEvents = analyzePhoneCctvEvents({
        predictions: preds,
        state: sideStateRef.current,
        videoWidth,
        videoHeight,
        cameraSource: 'side',
      });
      dispatchMergedEvents([], sideEvents);
      if (preds.length) setSideActive(true);
      pendingSideRef.current = false;
    });

    frontWorkerRef.current = frontWorker;
    sideWorkerRef.current = sideWorker;

    return () => {
      try { frontWorker.terminate(); } catch (e) {}
      try { sideWorker.terminate(); } catch (e) {}
      frontWorkerRef.current = null;
      sideWorkerRef.current = null;
    };
  }, [drawBoxes, drawBoxesSide, dispatchMergedEvents]);

  useEffect(() => {
    if (!active) {
      setStatusLabel('Paused');
      return;
    }
    if (!frontReady) return;

    setStatusLabel('Initializing');
    const tick = async () => {
      const start = performance.now();
      await analyzeFrame();
      const elapsed = performance.now() - start;
      const nextDelay = Math.min(MAX_DETECTION_INTERVAL_MS, Math.max(MIN_DETECTION_INTERVAL_MS, DETECTION_INTERVAL_MS - elapsed));
      detectTimerRef.current = window.setTimeout(tick, nextDelay);
    };
    tick();

    return () => {
      if (detectTimerRef.current) {
        window.clearTimeout(detectTimerRef.current);
        detectTimerRef.current = null;
      }
    };
  }, [active, analyzeFrame, frontReady]);

  useEffect(() => {
    if (!active || !sideCameraUrl) return;
    if (!sideReady) return;
    const sideTick = async () => {
      const start = performance.now();
      await analyzeSideFrame();
      const elapsed = performance.now() - start;
      const nextDelay = Math.min(MAX_DETECTION_INTERVAL_MS, Math.max(MIN_DETECTION_INTERVAL_MS, DETECTION_INTERVAL_MS - elapsed));
      sideDetectTimerRef.current = window.setTimeout(sideTick, nextDelay);
    };
    sideTick();
    return () => {
      if (sideDetectTimerRef.current) {
        window.clearTimeout(sideDetectTimerRef.current);
        sideDetectTimerRef.current = null;
      }
    };
  }, [active, analyzeSideFrame, sideReady, sideCameraUrl]);

  useEffect(() => {
    if (frontReady && sideReady) {
      setStatusLabel('Monitoring');
    }
  }, [frontReady, sideReady]);

  // Handle camera availability
  const handleUserMedia = () => {
    setCameraActive(true);
    setStatusLabel('Camera active');
    const videoStream = webcamRef.current?.video?.srcObject || webcamRef.current?.stream;
    if (videoStream) {
      startMediaRecorder(videoStream);
    }
  };
  const handleUserMediaError = () => {
    setCameraActive(false);
    setStatusLabel('Camera blocked');
    triggerViolation({
      event_type: 'camera_blocked',
      details: 'Camera access denied',
      camera_source: 'front'
    }).catch(() => {});
  };

  useEffect(() => {
    // Setup: No setup needed for media recorder cleanup
    // Cleanup: Stop the media recorder on unmount
    return () => {
      if (mediaRecorderRef.current) {
        try {
          mediaRecorderRef.current.stop();
        } catch (err) {
          // ignore cleanup errors
        }
        mediaRecorderRef.current = null;
      }
    };
  }, []);

  // Attach side video URL when provided
  useEffect(() => {
    if (!sideCameraUrl) return;
    const video = sideVideoRef.current;
    if (!video) return;
    // set src and attempt to play; if browser can't play, user can use MJPEG image stream fallback
    try {
      video.src = sideCameraUrl;
      video.play().catch(() => {});
    } catch (err) {
      console.warn('Failed to start side video', err);
    }
  }, [sideCameraUrl]);

  const cameraStatus = cameraActive ? 'ok' : statusLabel === 'Camera blocked' ? 'error' : 'checking';
  const detectionStatus = frontReady && sideReady ? (statusLabel === 'Monitoring' ? 'ok' : 'warning') : 'checking';

  // Show fallback UI if permission is denied
  if (permissionDenied) {
    return (
      <div className="glass-card overflow-hidden">
        <div className="relative aspect-video bg-surface-700 flex items-center justify-center">
          <div className="text-center px-6 py-8 max-w-sm">
            <div className="mb-4 text-4xl text-red-400">📷</div>
            <h3 className="text-lg font-semibold text-white mb-2">Camera Permission Denied</h3>
            <p className="text-sm text-slate-300 mb-6">
              ExamShield requires camera access for proctoring. Please enable camera permissions in your browser settings and try again.
            </p>
            <div className="bg-surface-900/60 border border-red-500/30 rounded-lg p-4 mb-6 text-xs text-slate-400 text-left">
              <p className="font-semibold text-red-400 mb-2">How to enable camera:</p>
              <ol className="list-decimal list-inside space-y-1">
                <li>Click the lock icon in the address bar</li>
                <li>Find "Camera" in permissions</li>
                <li>Change it to "Allow"</li>
                <li>Refresh the page</li>
              </ol>
            </div>
            <button
              onClick={onRetryPermission}
              disabled={permissionLoading}
              className="btn-primary px-6 py-2 rounded-lg text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {permissionLoading ? 'Requesting Permission…' : '🔄 Retry Permission'}
            </button>
          </div>
        </div>
        <div className="p-3 grid grid-cols-3 gap-2">
          {[
            { label: 'Camera', status: 'error', value: 'Blocked' },
            { label: 'AI', status: 'error', value: 'Blocked' },
            { label: 'Status', status: 'error', value: 'Permission Denied' },
          ].map(item => (
            <div key={item.label} className="text-center">
              <div className="flex items-center justify-center gap-1 mb-0.5">
                <span className={`status-dot ${item.status === 'ok' ? 'active' : item.status === 'warning' ? 'warning' : 'error'}`} />
                <span className="text-xs text-slate-400">{item.label}</span>
              </div>
              <span className={`text-xs font-semibold ${item.status === 'ok' ? 'text-emerald-400' : item.status === 'warning' ? 'text-amber-400' : 'text-red-400'}`}>
                {item.value}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="glass-card overflow-hidden">
      <div className="relative aspect-video bg-surface-700 grid grid-cols-2 gap-2">
        <div className="relative w-full h-full">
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
        </div>

        <div className="relative w-full h-full bg-black/40">
          {/* Side camera: use video element for IP streams or MJPEG sources */}
          <video ref={sideVideoRef} className="w-full h-full object-cover" playsInline muted />
          <canvas ref={sideCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />
          {!sideActive && (
            <div className="absolute inset-0 flex items-center justify-center text-white/70 text-sm">Side camera initializing…</div>
          )}
        </div>

        {warningLabel && (
          <div className="absolute bottom-3 left-3 bg-red-900/85 text-white text-xs px-3 py-2 rounded-lg shadow-lg">
            ⚠ {warningLabel}
          </div>
        )}

        {((!frontReady || !sideReady) || statusLabel === 'Initializing') && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/20">
            <div className="text-white text-sm">Loading AI detector…</div>
          </div>
        )}

        {cameraActive && (
          <div className="absolute top-2 left-2 flex items-center gap-1.5 bg-surface-900/60 backdrop-blur px-2 py-1 rounded text-xs text-cyan-400 font-mono">
            <span className="status-dot active" />
            LIVE
          </div>
        )}
      </div>

      <div className="p-3 grid grid-cols-3 gap-2">
        {[
          { label: 'Camera', status: cameraStatus, value: cameraActive ? 'Active' : 'Blocked' },
          { label: 'AI', status: detectionStatus, value: frontReady && sideReady ? 'Ready' : 'Loading' },
          { label: 'Status', status: detectionStatus, value: statusLabel },
        ].map(item => (
          <div key={item.label} className="text-center">
            <div className="flex items-center justify-center gap-1 mb-0.5">
              <span className={`status-dot ${item.status === 'ok' ? 'active' : item.status === 'warning' ? 'warning' : 'error'}`} />
              <span className="text-xs text-slate-400">{item.label}</span>
            </div>
            <span className={`text-xs font-semibold ${item.status === 'ok' ? 'text-emerald-400' : item.status === 'warning' ? 'text-amber-400' : 'text-red-400'}`}>
              {item.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
