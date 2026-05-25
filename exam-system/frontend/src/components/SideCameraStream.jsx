import React, { useState, useCallback, useEffect, useRef } from 'react';
import { analyzePhoneCctvEvents, createSecondaryState } from '../ai/dualCameraManager';

// Socket service is optional; teacher dashboard will pass it when available
import socketService from '../services/socketService';

/**
 * SideCameraStream Component
 * 
 * Displays MJPEG streams from IP cameras using <img> tag
 * - Prevents infinite reload loops
 * - Only updates URL on explicit action (button click/Enter)
 * - Clean loading and error states
 * - Cache busting with timestamps
 */

function SideCameraStream({
  onStreamChange = () => {},
  onConnected = () => {},
  onDisconnected = () => {},
  onViolation = () => {},
  onDetections = () => {},
  defaultUrl = '',
  width = '100%',
  height = '100%',
  label = 'Camera Stream',
  studentId = null,
  examId = null,
  detectionInterval = 1000,
  confidenceThreshold = 0.5,
  consecutiveConfirmations = 3,
}) {
  const [inputUrl, setInputUrl] = useState(defaultUrl);
  const [streamUrl, setStreamUrl] = useState(defaultUrl);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [isConnected, setIsConnected] = useState(!!defaultUrl);
  const [workerReady, setWorkerReady] = useState(false);
  const imgRef = useRef(null);
  const overlayRef = useRef(null);
  const workerRef = useRef(null);
  const detectionTimerRef = useRef(null);
  const sideStateRef = useRef(createSecondaryState());

  const getSeverityFromEventType = useCallback((eventType) => {
    switch (eventType) {
      case 'phone_detected':
      case 'unauthorized_object':
      case 'multiple_person_side':
      case 'hand_movement':
      case 'side_face':
        return 'high';
      case 'book_detected':
      case 'paper_detected':
      case 'earphone_detected':
      case 'leaving_seat':
        return 'medium';
      default:
        return 'medium';
    }
  }, []);

  const captureScreenshot = useCallback(async (predictions = []) => {
    const img = imgRef.current;
    if (!img || !img.naturalWidth || !img.naturalHeight) {
      return null;
    }

    try {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.font = '18px ui-sans-serif, system-ui';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
      ctx.textBaseline = 'top';

      predictions.forEach(p => {
        if (p.score < confidenceThreshold) return;
        const [x, y, w, h] = p.bbox;
        ctx.strokeRect(x, y, w, h);
        const label = `${p.class} ${(p.score * 100).toFixed(0)}%`;
        const textWidth = ctx.measureText(label).width + 10;
        ctx.fillRect(x - 1, y - 22, textWidth, 22);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(label, x + 4, y - 20);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
      });

      return canvas.toDataURL('image/jpeg', 0.75);
    } catch (err) {
      console.warn('[SideCameraStream] Screenshot capture failed:', err);
      return null;
    }
  }, [confidenceThreshold]);

  const createViolationPayload = useCallback((event, screenshotDataUrl) => {
    const type = event.event_type || event.type || 'unknown';
    return {
      examId,
      studentId,
      type,
      severity: getSeverityFromEventType(type),
      timestamp: event.timestamp || new Date().toISOString(),
      details: event.details || event.detail || '',
      cameraSource: event.camera_source || event.cameraSource || 'side',
      screenshotDataUrl,
      rawEvent: event,
    };
  }, [examId, getSeverityFromEventType, studentId]);

  // Update stream URL with cache busting
  const connectCamera = useCallback((url) => {
    if (!url || url.trim() === '') {
      setStreamUrl('');
      setIsConnected(false);
      setError('');
      onStreamChange('');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      // Validate URL format
      new URL(url);

      // Add cache busting timestamp to prevent browser caching
      const urlWithTimestamp = url.includes('?')
        ? `${url}&t=${Date.now()}`
        : `${url}?t=${Date.now()}`;

      setStreamUrl(urlWithTimestamp);
      setIsConnected(true);
      onStreamChange(url);
      setIsLoading(false);
    } catch (err) {
      setError('Invalid URL format. Please enter a valid camera stream URL.');
      setIsConnected(false);
      setStreamUrl('');
      setIsLoading(false);
    }
  }, [onStreamChange]);

  // Handle input change
  const handleInputChange = (e) => {
    setInputUrl(e.target.value);
  };

  // Handle connect button click
  const handleConnect = () => {
    connectCamera(inputUrl);
  };

  // Handle Enter key
  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      connectCamera(inputUrl);
    }
  };

  // Handle disconnect
  const handleDisconnect = () => {
    setInputUrl('');
    setStreamUrl('');
    setIsConnected(false);
    setError('');
    onStreamChange('');
  };

  // Handle image load
  const handleImageLoad = () => {
    if (isLoading) {
      setIsLoading(false);
    }
    setIsConnected(true);
    setError('');
    onConnected(streamUrl);
  };

  // Handle image error
  const handleImageError = () => {
    setError('Failed to load camera stream. Check the URL and try again.');
    setIsConnected(false);
    setIsLoading(false);
    onDisconnected();
    // Emit camera offline to server
    try {
      if (socketService && socketService.isSocketConnected && examId) {
        socketService.emit('camera-offline', { studentId, examId, cameraType: 'side', reason: 'image_error' });
      }
    } catch (e) { /* ignore */ }
  };

  // Update stream when defaultUrl changes
  useEffect(() => {
    if (defaultUrl && defaultUrl !== streamUrl.replace(/[?&]t=\d+/, '')) {
      setInputUrl(defaultUrl);
      connectCamera(defaultUrl);
    }
  }, [defaultUrl, streamUrl, connectCamera]);

  // Initialize worker for side camera detection
  useEffect(() => {
    const worker = new Worker('/detectorWorker.js');
    workerRef.current = worker;

    worker.onmessage = async (e) => {
      const msg = e.data;
      if (!msg) return;
      if (msg.type === 'ready') {
        setWorkerReady(true);
        return;
      }
      if (msg.type === 'error') {
        console.warn('[SideCameraStream] Worker error:', msg.message);
        return;
      }
      if (msg.type === 'result') {
        const predictions = Array.isArray(msg.predictions) ? msg.predictions : [];
        const img = imgRef.current;
        const overlay = overlayRef.current;
        if (img && overlay) {
          overlay.width = img.naturalWidth || overlay.clientWidth;
          overlay.height = img.naturalHeight || overlay.clientHeight;
          const ctx = overlay.getContext('2d');
          if (ctx) {
            ctx.clearRect(0, 0, overlay.width, overlay.height);
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
            ctx.lineWidth = 2;
            ctx.font = '14px ui-sans-serif, system-ui';
            ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
            predictions.forEach(pred => {
              if (pred.score < confidenceThreshold) return;
              const [x, y, w, h] = pred.bbox;
              ctx.strokeRect(x, y, w, h);
              const label = `${pred.class} ${(pred.score * 100).toFixed(0)}%`;
              const textWidth = ctx.measureText(label).width + 10;
              ctx.fillRect(x - 1, y - 20, textWidth, 20);
              ctx.fillStyle = '#fff';
              ctx.fillText(label, x + 4, y - 4);
              ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
            });
          }
        }

        const counts = { person: 0, laptop: 0, phone: 0, tv: 0, book: 0 };
        predictions.forEach(p => {
          const cls = (p.class || '').toLowerCase();
          if (cls.includes('person')) counts.person += 1;
          if (cls.includes('laptop')) counts.laptop += 1;
          if (cls.includes('cell phone') || cls.includes('phone') || cls.includes('mobile')) counts.phone += 1;
          if (cls.includes('tv') || cls.includes('monitor') || cls.includes('screen')) counts.tv += 1;
          if (cls.includes('book')) counts.book += 1;
        });

        onDetections({ counts, predictions, timestamp: Date.now() });

        const screenshot = await captureScreenshot(predictions);

        const events = analyzePhoneCctvEvents({
          predictions: predictions.filter(p => p.score >= confidenceThreshold),
          state: sideStateRef.current,
          videoWidth: img?.naturalWidth || 640,
          videoHeight: img?.naturalHeight || 480,
          cameraSource: 'side',
        });

        if (events.length) {
          events.forEach(event => {
            const payload = createViolationPayload(event, screenshot);
            try {
              if (socketService && socketService.isSocketConnected && socketService.isSocketConnected()) {
                socketService.emit('violation-event', payload);
              }
            } catch (e) {
              console.warn('[SideCameraStream] Socket emit failed:', e);
            }
            onViolation(payload);
          });
        }
      }
    };

    worker.postMessage({ type: 'init' });

    return () => {
      if (detectionTimerRef.current) {
        clearInterval(detectionTimerRef.current);
        detectionTimerRef.current = null;
      }
      if (workerRef.current) {
        try { workerRef.current.terminate(); } catch (e) { }
        workerRef.current = null;
      }
    };
  }, [confidenceThreshold, createViolationPayload, captureScreenshot, examId, onDetections, onViolation, studentId]);

  const runDetection = useCallback(async () => {
    if (!workerReady || !streamUrl || !imgRef.current || !workerRef.current) return;
    const img = imgRef.current;
    if (!img.naturalWidth || !img.naturalHeight) return;
    try {
      const bitmap = await createImageBitmap(img);
      workerRef.current.postMessage({ type: 'detect', imageBitmap: bitmap, meta: { camera_source: 'side' } }, [bitmap]);
    } catch (err) {
      console.warn('[SideCameraStream] Detection failed', err);
    }
  }, [streamUrl, workerReady]);

  // Detection interval loop
  useEffect(() => {
    if (!streamUrl || !workerReady) return;

    if (detectionTimerRef.current) {
      clearInterval(detectionTimerRef.current);
      detectionTimerRef.current = null;
    }

    detectionTimerRef.current = window.setInterval(() => {
      runDetection();
    }, detectionInterval);

    return () => {
      if (detectionTimerRef.current) {
        clearInterval(detectionTimerRef.current);
        detectionTimerRef.current = null;
      }
    };
  }, [streamUrl, workerReady, detectionInterval, runDetection]);

  return (
    <div
      style={{
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#1a1a1a',
        borderRadius: '8px',
        overflow: 'hidden',
        border: '1px solid #333',
      }}
    >
      {/* Controls Section */}
      <div style={{ padding: '12px', borderBottom: '1px solid #333' }}>
        <label
          style={{
            display: 'block',
            fontSize: '12px',
            fontWeight: '600',
            color: '#888',
            textTransform: 'uppercase',
            marginBottom: '8px',
          }}
        >
          {label}
        </label>

        <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
          <input
            type="text"
            placeholder="Enter camera URL (e.g., http://192.168.1.100:8080/video)"
            value={inputUrl}
            onChange={handleInputChange}
            onKeyPress={handleKeyPress}
            style={{
              flex: 1,
              padding: '8px 12px',
              fontSize: '13px',
              backgroundColor: '#2a2a2a',
              border: '1px solid #444',
              borderRadius: '4px',
              color: '#fff',
              outline: 'none',
            }}
          />
          {isConnected ? (
            <button
              onClick={handleDisconnect}
              style={{
                padding: '8px 16px',
                backgroundColor: '#ef4444',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: '600',
                transition: 'background-color 0.2s',
              }}
              onMouseOver={(e) => (e.target.style.backgroundColor = '#dc2626')}
              onMouseOut={(e) => (e.target.style.backgroundColor = '#ef4444')}
            >
              Disconnect
            </button>
          ) : (
            <button
              onClick={handleConnect}
              style={{
                padding: '8px 16px',
                backgroundColor: '#10b981',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: '600',
                transition: 'background-color 0.2s',
              }}
              onMouseOver={(e) => (e.target.style.backgroundColor = '#059669')}
              onMouseOut={(e) => (e.target.style.backgroundColor = '#10b981')}
            >
              Connect
            </button>
          )}
        </div>

        {/* Status */}
        {error && (
          <div
            style={{
              padding: '8px 12px',
              backgroundColor: '#7f1d1d',
              color: '#fca5a5',
              borderRadius: '4px',
              fontSize: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <span style={{ fontWeight: '600' }}>⚠</span>
            {error}
          </div>
        )}

        {isLoading && (
          <div
            style={{
              padding: '8px 12px',
              backgroundColor: '#78350f',
              color: '#fcd34d',
              borderRadius: '4px',
              fontSize: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <span style={{ animation: 'spin 1s linear infinite' }}>⟳</span>
            Connecting to camera...
          </div>
        )}

        {isConnected && !error && !isLoading && (
          <div
            style={{
              padding: '8px 12px',
              backgroundColor: '#064e3b',
              color: '#86efac',
              borderRadius: '4px',
              fontSize: '12px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <span>●</span>
            Camera connected
          </div>
        )}
      </div>

      {/* Stream Display */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#000',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {streamUrl ? (
          <div style={{ position: 'relative', width: '100%', height: '100%' }}>
            <img
              ref={imgRef}
              crossOrigin="anonymous"
              src={streamUrl}
              alt="Camera Stream"
              onLoad={handleImageLoad}
              onError={handleImageError}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: isLoading ? 'none' : 'block',
              }}
            />

            {/* Overlay canvas for bounding boxes */}
            <canvas
              ref={overlayRef}
              style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
            />

            {isLoading && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '12px',
                  color: '#666',
                }}
              >
                <div style={{ fontSize: '24px', animation: 'spin 1s linear infinite' }}>⟳</div>
                <div style={{ fontSize: '12px' }}>Connecting...</div>
              </div>
            )}
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '8px',
              color: '#666',
              textAlign: 'center',
              padding: '20px',
            }}
          >
            <div style={{ fontSize: '32px' }}>📹</div>
            <div style={{ fontSize: '13px', fontWeight: '600' }}>No Camera Connected</div>
            <div style={{ fontSize: '11px', color: '#555' }}>
              Enter a valid camera stream URL and click Connect
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes spin {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }
      `}</style>
    </div>
  );
}

export default SideCameraStream;
