import React, { useEffect, useRef, useState, useCallback } from 'react';
import Webcam from 'react-webcam';
import * as cocoSsd from '@tensorflow-models/coco-ssd';
import '@tensorflow/tfjs';

const CAMERA_CONSTRAINTS = { width: 640, height: 480, facingMode: 'user' };
const DETECTION_INTERVAL_MS = 800;
const WARNING_OBJECTS = ['cell phone', 'laptop', 'book', 'headphones'];

export default function WebcamMonitor({ onViolation, active = true }) {
  const webcamRef = useRef(null);
  const canvasRef = useRef(null);
  const detectTimerRef = useRef(null);
  const cooldownsRef = useRef({});

  const [model, setModel] = useState(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [statusLabel, setStatusLabel] = useState('Loading');
  const [warningLabel, setWarningLabel] = useState(null);

  const setCooldown = (key) => { cooldownsRef.current[key] = Date.now(); };
  const onCooldown = (key, ms = 4000) => {
    const last = cooldownsRef.current[key];
    return last && Date.now() - last < ms;
  };

  const triggerViolation = useCallback((type, detail) => {
    if (onCooldown(type, 5000)) return;
    setCooldown(type);
    setWarningLabel(detail);
    setTimeout(() => setWarningLabel(null), 4200);

    const screenshot = webcamRef.current?.getScreenshot({ width: 320, height: 240 });
    onViolation?.(type, detail, screenshot);
  }, [onViolation]);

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

  const analyzeFrame = useCallback(async () => {
    if (!active || !model) return;
    const webCam = webcamRef.current;
    const video = webCam?.video;
    if (!video || video.readyState !== 4) return;

    try {
      const predictions = await model.detect(video);
      drawBoxes(predictions);

      const persons = predictions.filter(p => p.class === 'person' && p.score > 0.6);
      if (persons.length === 0) {
        triggerViolation('no_face', 'No face detected');
      } else if (persons.length > 1) {
        triggerViolation('multiple_face', 'Multiple people detected');
      }

      const objects = predictions.filter(p => WARNING_OBJECTS.includes(p.class) && p.score > 0.6);
      if (objects.length) {
        const top = objects[0];
        const readable = top.class === 'cell phone' ? 'Cell Phone' : top.class.charAt(0).toUpperCase() + top.class.slice(1);
        triggerViolation('object_detected', `${readable} detected (${Math.round(top.score * 100)}%)`);
      }

      setStatusLabel('Monitoring');
    } catch (err) {
      console.warn('Detection error', err);
    }
  }, [active, drawBoxes, model, triggerViolation]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const loaded = await cocoSsd.load();
        if (!cancelled) setModel(loaded);
      } catch (err) {
        console.error('Failed to load detection model', err);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!active) {
      setStatusLabel('Paused');
      return;
    }
    if (!model) return;

    setStatusLabel('Initializing');
    const tick = async () => {
      await analyzeFrame();
      detectTimerRef.current = window.setTimeout(tick, DETECTION_INTERVAL_MS);
    };
    tick();

    return () => {
      if (detectTimerRef.current) {
        window.clearTimeout(detectTimerRef.current);
        detectTimerRef.current = null;
      }
    };
  }, [active, analyzeFrame, model]);

  // Handle camera availability
  const handleUserMedia = () => {
    setCameraActive(true);
    setStatusLabel('Camera active');
  };
  const handleUserMediaError = () => {
    setCameraActive(false);
    setStatusLabel('Camera blocked');
    triggerViolation('camera_blocked', 'Camera access denied');
  };

  const cameraStatus = cameraActive ? 'ok' : statusLabel === 'Camera blocked' ? 'error' : 'checking';
  const detectionStatus = model ? (statusLabel === 'Monitoring' ? 'ok' : 'warning') : 'checking';

  return (
    <div className="glass-card overflow-hidden">
      <div className="relative aspect-video bg-surface-700">
        <Webcam
          ref={webcamRef}
          audio={false}
          mirrored
          screenshotFormat="image/jpeg"
          videoConstraints={CAMERA_CONSTRAINTS}
          onUserMedia={handleUserMedia}
          onUserMediaError={handleUserMediaError}
          className="w-full h-full object-cover"
        />
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />

        {warningLabel && (
          <div className="absolute bottom-3 left-3 bg-red-900/85 text-white text-xs px-3 py-2 rounded-lg shadow-lg">
            ⚠ {warningLabel}
          </div>
        )}

        {(!model || statusLabel === 'Initializing') && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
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
          { label: 'AI', status: detectionStatus, value: model ? 'Ready' : 'Loading' },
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
