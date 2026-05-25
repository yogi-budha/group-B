import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useSocket } from '../hooks/useSocket';
import API from '../services/api';
import { checkCameraPermissionStatus, CAMERA_PERMISSION_STATUS } from '../utils/cameraPermissions';

const FRAME_INTERVAL_MS = 500;
const CAMERA_RETRY_INTERVAL_MS = 2000;

export default function PhoneCameraPage() {
  const [searchParams] = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  const [examId, setExamId] = useState(null);

  const [status, setStatus] = useState('initializing');
  const [error, setError] = useState(null);
  const [frameCount, setFrameCount] = useState(0);
  const [fps, setFps] = useState(0);
  const [connectionTime, setConnectionTime] = useState(null);
  const [cameraOfflineSince, setCameraOfflineSince] = useState(null);
  const [permissionStatus, setPermissionStatus] = useState(CAMERA_PERMISSION_STATUS.UNKNOWN);

  const streamRef = useRef(null);
  const frameTimerRef = useRef(null);
  const retryTimerRef = useRef(null);
  const fpsCounterRef = useRef({ framesSent: 0, lastUpdate: Date.now() });

  const { socket, isConnected, emit, on, joinRoom, leaveRoom } = useSocket(token, user?._id);

  const statusMessages = {
    initializing: 'Initializing...',
    connecting: 'Connecting camera...',
    streaming: 'Streaming to exam...',
    retrying: 'Retrying camera connection...',
    offline: 'Camera offline. Retrying...',
    error: 'Connection error',
    ended: 'Stream closed',
  };

  useEffect(() => {
    const queryExamId = searchParams.get('examId');
    if (!queryExamId) {
      setError('Missing examId in URL. Use /phone-camera?examId=<examId>');
      setStatus('error');
      return;
    }
    setExamId(queryExamId);
  }, [searchParams]);

  const emitCameraStatus = useCallback((isActive) => {
    if (!examId || !user?._id) return;
    emit('camera-status-change', {
      examId,
      studentId: user._id,
      cameraType: 'phone',
      isActive,
      timestamp: new Date().toISOString(),
    });
  }, [emit, examId, user?._id]);

  const initializeCamera = useCallback(async (isRetry = false) => {
    try {
      setError(null);
      setPermissionStatus(await checkCameraPermissionStatus());
      setStatus(isRetry ? 'retrying' : 'connecting');

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: { ideal: 'environment' } },
        audio: false,
      });

      streamRef.current = stream;
      setStatus('streaming');
      setConnectionTime(Date.now());
      setCameraOfflineSince(null);
      emitCameraStatus(true);
    } catch (err) {
      const message = err?.message || 'Failed to access camera';
      setError(message);
      setStatus('offline');
      setCameraOfflineSince(Date.now());
      emit('camera-offline', {
        studentId: user?._id,
        examId,
        cameraType: 'phone',
        reason: message,
        timestamp: new Date().toISOString(),
      });

      if (!retryTimerRef.current) {
        retryTimerRef.current = setTimeout(() => {
          retryTimerRef.current = null;
          initializeCamera(true);
        }, CAMERA_RETRY_INTERVAL_MS);
      }
    }
  }, [emit, examId, user?._id, emitCameraStatus]);

  const sendFrame = useCallback(async (canvas) => {
    if (!examId || !user?._id) return;

    try {
      const dataURL = canvas.toDataURL('image/jpeg', 0.65);
      await API.post('/phone-camera/frame', {
        examId,
        frame: dataURL,
        timestamp: Date.now(),
        dimensions: { width: canvas.width, height: canvas.height },
        metadata: { source: 'phone-camera' },
      }, { timeout: 5000 });

      fpsCounterRef.current.framesSent += 1;
      const now = Date.now();
      const delta = now - fpsCounterRef.current.lastUpdate;
      if (delta >= 1000) {
        setFps(fpsCounterRef.current.framesSent);
        fpsCounterRef.current.framesSent = 0;
        fpsCounterRef.current.lastUpdate = now;
      }
      setFrameCount((count) => count + 1);
    } catch (err) {
      console.warn('Frame send failed:', err?.message || err);
    }
  }, [examId, user?._id]);

  const startFrameCapture = useCallback(() => {
    if (!streamRef.current) return;

    const video = document.createElement('video');
    video.srcObject = streamRef.current;
    video.muted = true;
    video.playsInline = true;
    video.play().catch(() => {});

    const capture = () => {
      if (!streamRef.current || streamRef.current.getVideoTracks().length === 0) {
        return;
      }

      const canvas = document.createElement('canvas');
      const settings = streamRef.current.getVideoTracks()[0].getSettings();
      canvas.width = settings.width || 640;
      canvas.height = settings.height || 480;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      sendFrame(canvas);
      frameTimerRef.current = window.setTimeout(capture, FRAME_INTERVAL_MS);
    };

    capture();
  }, [sendFrame]);

  useEffect(() => {
    if (!examId || !user?._id || authLoading) return;
    if (!isConnected) return;

    joinRoom(`exam-${examId}`);
    joinRoom(`user-${user._id}`);
    emit('join-exam', { examId, userId: user._id, role: 'mobile' });
  }, [authLoading, examId, isConnected, joinRoom, emit, user?._id]);

  useEffect(() => {
    if (status === 'streaming') {
      startFrameCapture();
    }
    return () => {
      if (frameTimerRef.current) {
        window.clearTimeout(frameTimerRef.current);
      }
    };
  }, [status, startFrameCapture]);

  useEffect(() => {
    if (!socket) return;

    const handleExamPaused = () => setStatus('offline');
    const handleExamEnded = () => setStatus('ended');
    const handleCameraOffline = () => {
      setStatus('offline');
      setError('Camera stream interrupted.');
    };

    socket.on('exam-paused', handleExamPaused);
    socket.on('exam-ended', handleExamEnded);
    socket.on('camera-offline-alert', handleCameraOffline);

    return () => {
      socket.off('exam-paused', handleExamPaused);
      socket.off('exam-ended', handleExamEnded);
      socket.off('camera-offline-alert', handleCameraOffline);
    };
  }, [socket]);

  useEffect(() => {
    if (!examId || !user?._id || authLoading) return;
    if (status === 'initializing') {
      initializeCamera();
    }
  }, [authLoading, examId, initializeCamera, status, user?._id]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (retryTimerRef.current) {
        window.clearTimeout(retryTimerRef.current);
      }
      if (frameTimerRef.current) {
        window.clearTimeout(frameTimerRef.current);
      }
      if (examId) {
        API.post('/phone-camera/close', { examId }).catch(() => {});
      }
      if (user?._id) {
        leaveRoom(`exam-${examId}`);
        leaveRoom(`user-${user._id}`);
      }
    };
  }, [examId, leaveRoom, user?._id]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white">
        <p>Checking authentication…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="max-w-5xl mx-auto p-4">
        <div className="mb-4 text-sm text-slate-400">
          Mobile side camera stream for exam {examId || 'unknown'}
        </div>
        <div className="rounded-xl overflow-hidden bg-slate-950 shadow-xl">
          <video
            ref={(video) => {
              if (video && streamRef.current) {
                video.srcObject = streamRef.current;
                video.play().catch(() => {});
              }
            }}
            autoPlay
            playsInline
            muted
            className="w-full h-[64vh] object-cover bg-black"
          />
          <div className="p-4 grid gap-3 md:grid-cols-3">
            <div>
              <div className="text-xs uppercase tracking-[0.2em] text-slate-500">Status</div>
              <div className="mt-2 text-lg font-semibold">{statusMessages[status] || status}</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-[0.2em] text-slate-500">Frames Sent</div>
              <div className="mt-2 text-lg font-semibold">{frameCount}</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-[0.2em] text-slate-500">FPS</div>
              <div className="mt-2 text-lg font-semibold">{fps}</div>
            </div>
          </div>
          {error && (
            <div className="p-4 bg-red-950 text-red-200">
              <div className="font-semibold">Error</div>
              <p>{error}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
