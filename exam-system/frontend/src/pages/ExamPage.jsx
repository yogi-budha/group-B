import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { examAPI, resultAPI, proctoringAPI, examSessionAPI } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { useSocket } from '../hooks/useSocket';
import { requestCameraPermission } from '../utils/cameraPermissions';
import WebcamMonitor from '../components/WebcamMonitor';
import SideCameraStream from '../components/SideCameraStream';
import MobileWebRTCCapture from '../components/MobileWebRTCCapture';
import { socketService } from '../services/socketService';

const MAX_VIOLATIONS = 30;

export default function ExamPage() {
  const { examId } = useParams();
  const navigate = useNavigate();
  useAuth();

  const [exam, setExam] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const answersRef = useRef({});
  const [currentQ, setCurrentQ] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [violations, setViolations] = useState([]);
  const [violationCount, setViolationCount] = useState(0);
  const [violationMsg, setViolationMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [phase, setPhase] = useState('loading'); // loading | running | submitted
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [flashWarning, setFlashWarning] = useState(false);
  const [result, setResult] = useState(null);
  const [submitMessage, setSubmitMessage] = useState('');
  const [submitError, setSubmitError] = useState(false);
  const [cameraPermissionDenied, setCameraPermissionDenied] = useState(false);
  const [permissionLoading, setPermissionLoading] = useState(false);
  const [sessionStarting, setSessionStarting] = useState(false);
  const [sessionError, setSessionError] = useState(null);
  const [sessionId, setSessionId] = useState(null);
  const [showPhoneCameraModal, setShowPhoneCameraModal] = useState(false);
  // ✅ NEW: Track side camera status for backend session state
  const [sideCameraActive, setSideCameraActive] = useState(false);
  const questionsRef = useRef([]);

  const startTimeRef = useRef(Date.now());
  const violationCooldowns = useRef({});
  const submittedRef = useRef(false);
  const socketRef = useRef(null);
  // ✅ NEW: Prevent duplicate updates to backend
  const sideCameraUpdateRef = useRef(null);

  const handleSubmit = useCallback(async (auto = false) => {
    if (submittedRef.current) return;
    setSubmitting(true);
    setSubmitError(false);
    setSubmitMessage(auto ? 'Auto-submitting due to too many warnings…' : 'Submitting exam…');

    try {
      const timeTaken = Math.floor((Date.now() - startTimeRef.current) / 1000);
      const answersArray = (questionsRef.current || []).map(q => ({
        questionId: q._id,
        selectedOption: answersRef.current[q._id] !== undefined ? answersRef.current[q._id] : -1
      }));
      const res = await resultAPI.submit({
        examId,
        answers: answersArray,
        timeTaken,
        autoSubmitted: auto
      });

      submittedRef.current = true;
      setResult(res.data);
      setPhase('submitted');

      if (res.data.alreadySubmitted) {
        setSubmitMessage('Submission updated. Displaying latest result.');
      } else {
        setSubmitMessage(auto ? 'Auto-submitted due to too many warnings.' : 'Exam submitted successfully.');
      }

      // Exit fullscreen
      if (document.fullscreenElement) document.exitFullscreen?.();
    } catch (err) {
      submittedRef.current = false;
      setSubmitError(true);
      setSubmitMessage(
        err?.response?.data?.message
          ? `Submission failed: ${err.response.data.message}`
          : 'Submission failed. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }, [examId]);

  const triggerViolation = useCallback(async (eventOrType, detail, snapshot, source = 'front', confidence = null, eventType = null) => {
    if (submittedRef.current || phase !== 'running') return;

    const event = typeof eventOrType === 'string'
      ? {
          event_type: eventType || eventOrType,
          details: detail,
          snapshot,
          camera_source: source,
          confidence,
        }
      : eventOrType;

    const typeKey = event.event_type || event.type;
    if (!typeKey) return;

    // Cooldown per type (5 seconds)
    const now = Date.now();
    if (violationCooldowns.current[typeKey] && now - violationCooldowns.current[typeKey] < 5000) return;
    violationCooldowns.current[typeKey] = now;

    const msgs = {
      camera_blocked: '⚠ Camera blocked or too dark!',
      no_face: '⚠ Face not detected! Look at the camera.',
      multiple_face: '⚠ Multiple faces detected!',
      object_detected: '⚠ Unauthorized object detected! Put it away.',
      tab_switch: '⚠ Tab switch detected!',
      fullscreen_exit: '⚠ Please return to fullscreen!',
      movement_detected: '⚠ Suspicious movement detected.',
      gaze_away: '⚠ Please look back at the camera.',
      head_pose: '⚠ Sudden head movement detected.',
      mobile_detected: '⚠ Mobile phone detected!',
      book_detected: '⚠ Book detected!',
      paper_detected: '⚠ Paper or book detected!',
      earphone_detected: '⚠ Earphones detected!',
      camera_dark: '⚠ Webcam is too dark!',
      person_absent: '⚠ Person absent from webcam!',
      multiple_person_side: '⚠ Multiple people detected in side view.',
      phone_detected: '⚠ Phone detected in side view.',
      leaving_seat: '⚠ Side camera reports seat vacated.',
      new_tab_attempt: '⚠ New tab/window attempt detected!',
      window_switch: '⚠ Window switch detected!',
    };

    setViolationMsg(msgs[typeKey] || '⚠ Violation detected');
    setFlashWarning(true);
    setTimeout(() => setFlashWarning(false), 800);
    setTimeout(() => setViolationMsg(''), 4000);

    setViolations(v => [...v, {
      event_type: typeKey,
      details: event.details,
      source: event.camera_source || source,
      confidence: event.confidence,
      timestamp: new Date(event.timestamp || Date.now()),
    }] );

    setViolationCount(c => {
      const next = c + 1;
      if (next >= MAX_VIOLATIONS) {
        setTimeout(() => handleSubmit(true), 500);
      }
      return next;
    });

    const apiTypeMap = {
      face_detected: 'movement_detected',
      multiple_face: 'multiple_face',
      person_absent: 'no_face',
      head_movement: 'head_movement',
      gaze_away: 'movement_detected',
      mobile_detected: 'object_detected',
      book_detected: 'object_detected',
      paper_detected: 'object_detected',
      earphone_detected: 'object_detected',
      camera_dark: 'camera_blocked',
      new_tab_attempt: 'browser_activity',
      window_switch: 'browser_activity',
    };
    const apiType = apiTypeMap[typeKey] || typeKey;

    try {
      await proctoringAPI.log({
        examId,
        type: apiType,
        details: event.details,
        snapshot: event.snapshot,
        evidence_video: event.evidence_video,
        source: event.camera_source || source,
        confidence: event.confidence,
        eventType: typeKey,
        timestamp: event.timestamp,
      });
    } catch {}
  }, [examId, phase, handleSubmit]);

  // ✅ NEW: Handle side camera connection/disconnection
  // This callback is triggered when the side camera's first frame loads successfully
  // or when it fails/disconnects. We then update the backend session state.
  const handleSideCameraConnection = useCallback(async (cameraUrl) => {
    // Safety check: session must be started
    if (!sessionId) {
      console.warn('[SIDE_CAMERA] Session not yet started, cannot update camera status');
      return;
    }

    // Track whether camera is active (connected with stream URL) or not (null/disconnected)
    const isConnected = !!cameraUrl;
    
    // Prevent duplicate updates - only update if status changed
    if (sideCameraUpdateRef.current === isConnected) {
      return;
    }
    sideCameraUpdateRef.current = isConnected;
    
    // Update local state
    setSideCameraActive(isConnected);
    
    console.log(`[SIDE_CAMERA] ${isConnected ? '✅ CONNECTED' : '❌ DISCONNECTED'}`, cameraUrl);

    try {
      // Update backend session state with current camera status
      // This ensures exam session records which cameras are active
      const response = await examSessionAPI.updateSession(sessionId, {
        sideCameraActive: isConnected,
        sideCameraUrl: cameraUrl || undefined,  // Store URL when connected
        sideCameraConnectedAt: isConnected ? new Date().toISOString() : undefined,
      });
      
      console.log('[SIDE_CAMERA] Backend updated:', {
        sessionId,
        sideCameraActive: isConnected,
        sideCameraUrl: cameraUrl,
      });
      
      // Emit socket event to notify teacher dashboard of camera status change
      if (socketRef.current && socketRef.current.connected) {
        socketRef.current.emit('side-camera-status', {
          sessionId,
          sideCameraActive: isConnected,
          studentId: localStorage.getItem('user') ? JSON.parse(localStorage.getItem('user'))._id : null,
          timestamp: new Date().toISOString(),
        });
      }
    } catch (err) {
      console.error('[SIDE_CAMERA] Failed to update backend:', err);
      // Reset the update tracker on error so we can retry
      sideCameraUpdateRef.current = null;
    }
  }, [sessionId]);

  // Prevent right click and copy-paste
  useEffect(() => {
    const prevent = e => e.preventDefault();
    document.addEventListener('contextmenu', prevent);
    document.addEventListener('copy', prevent);
    document.addEventListener('cut', prevent);
    return () => {
      document.removeEventListener('contextmenu', prevent);
      document.removeEventListener('copy', prevent);
      document.removeEventListener('cut', prevent);
    };
  }, []);

  // Detect new tab/window opening and keyboard shortcuts
  useEffect(() => {
    if (phase !== 'running') return;

    // Override window.open to detect attempts to open new windows
    const originalOpen = window.open;
    window.open = function(...args) {
      triggerViolation('new_tab_attempt', 'Attempt to open new tab/window detected').catch(() => {});
      return null; // Block the window.open
    };

    // Detect keyboard shortcuts for opening new tabs/windows
    const onKeyDown = (e) => {
      if (phase !== 'running') return;
      
      // Ctrl+T (new tab), Ctrl+N (new window), Ctrl+W (close tab)
      if ((e.ctrlKey || e.metaKey) && (e.key === 't' || e.key === 'n' || e.key === 'w')) {
        e.preventDefault();
        triggerViolation('new_tab_attempt', `Tab operation detected: ${e.key.toUpperCase()}`).catch(() => {});
      }
      // Alt+Tab (switch window)
      if ((e.altKey && e.key === 'Tab') || (e.metaKey && e.key === 'Tab')) {
        e.preventDefault();
        triggerViolation('window_switch', 'Window/app switch attempt detected').catch(() => {});
      }
    };

    document.addEventListener('keydown', onKeyDown);
    
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      window.open = originalOpen; // Restore original window.open
    };
  }, [phase, triggerViolation]);
  const enterFullscreen = useCallback(() => {
    document.documentElement.requestFullscreen?.()
      .then(() => setIsFullscreen(true))
      .catch(() => {});
  }, []);

  const handleRetryPermission = useCallback(async () => {
    setPermissionLoading(true);
    try {
      const granted = await requestCameraPermission();
      if (granted) {
        setCameraPermissionDenied(false);
      } else {
        setCameraPermissionDenied(true);
      }
    } catch (err) {
      console.error('Retry permission error:', err);
      setCameraPermissionDenied(true);
    } finally {
      setPermissionLoading(false);
    }
  }, []);

  // Initialize exam session and start monitoring
  const handleStartExam = useCallback(async () => {
    setSessionStarting(true);
    setSessionError(null);

    try {
      console.log('[EXAM_START] ========== Starting Exam Session ==========');
      console.log('[EXAM_START] Timestamp:', new Date().toISOString());
      
      // Step 1: Validate user session
      console.log('[EXAM_START] Step 1: Validating user session...');
      const storedUser = localStorage.getItem('user');
      if (!storedUser) {
        const errorMsg = 'Authentication failed: User session lost. Please login again.';
        console.error('[EXAM_START] ❌', errorMsg);
        setSessionError(errorMsg);
        setSessionStarting(false);
        return;
      }

      let user;
      try {
        user = JSON.parse(storedUser);
      } catch (parseErr) {
        const errorMsg = 'Authentication failed: Invalid user session data.';
        console.error('[EXAM_START] ❌', errorMsg, parseErr.message);
        setSessionError(errorMsg);
        setSessionStarting(false);
        return;
      }

      const student = user._id;
      if (!student) {
        const errorMsg = 'Authentication failed: User ID not found. Please login again.';
        console.error('[EXAM_START] ❌', errorMsg);
        setSessionError(errorMsg);
        setSessionStarting(false);
        return;
      }
      console.log('[EXAM_START] ✓ User validated. Student ID:', student);

      // Step 2: Validate exam data
      console.log('[EXAM_START] Step 2: Validating exam data...');
      if (!examId) {
        const errorMsg = 'Session creation failed: Exam ID missing. Please try again.';
        console.error('[EXAM_START] ❌', errorMsg);
        setSessionError(errorMsg);
        setSessionStarting(false);
        return;
      }
      if (!exam) {
        const errorMsg = 'Session creation failed: Exam data not loaded. Please refresh the page.';
        console.error('[EXAM_START] ❌', errorMsg);
        setSessionError(errorMsg);
        setSessionStarting(false);
        return;
      }
      if (!questions || questions.length === 0) {
        const errorMsg = 'Session creation failed: No questions found in exam. Please contact support.';
        console.error('[EXAM_START] ❌', errorMsg);
        setSessionError(errorMsg);
        setSessionStarting(false);
        return;
      }
      console.log('[EXAM_START] ✓ Exam validated:', exam.title, `(${questions.length} questions)`);

      // Step 3: Validate camera/webcam access (optional but recommended)
      console.log('[EXAM_START] Step 3: Checking webcam availability...');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        stream.getTracks().forEach(track => track.stop());
        console.log('[EXAM_START] ✓ Webcam is accessible');
      } catch (cameraErr) {
        console.warn('[EXAM_START] ⚠ Webcam check failed:', cameraErr.message);
        console.warn('[EXAM_START] Continuing - user may enable camera during exam');
      }

      // Step 4: Create exam session in backend
      console.log('[EXAM_START] Step 4: Creating exam session on backend...');
      console.log('[EXAM_START] Request payload:', {
        studentId: student,
        examId,
        startTime: new Date().toISOString(),
        ipAddress: 'client',
        deviceId: localStorage.getItem('deviceId') || `device-${Date.now()}`,
      });

      const sessionResponse = await examSessionAPI.create({
        studentId: student,
        examId,
        startTime: new Date(),
        ipAddress: 'client',
        userAgent: navigator.userAgent,
        deviceId: localStorage.getItem('deviceId') || `device-${Date.now()}`,
      });
      
      console.log('[EXAM_START] ✓ API Response status:', sessionResponse.status);
      console.log('[EXAM_START] ✓ Response data:', {
        sessionId: sessionResponse.data._id,
        status: sessionResponse.data.sessionStatus,
      });

      const newSessionId = sessionResponse.data._id;
      
      if (!newSessionId) {
        const errorMsg = 'Session creation failed: No session ID returned from server. Please try again.';
        console.error('[EXAM_START] ❌', errorMsg);
        setSessionError(errorMsg);
        setSessionStarting(false);
        return;
      }

      console.log('[EXAM_START] ✓ Session created successfully:', newSessionId);
      
      // Step 5: Store session data
      console.log('[EXAM_START] Step 5: Storing session data...');
      setSessionId(newSessionId);
      startTimeRef.current = Date.now();
      console.log('[EXAM_START] ✓ Session data stored locally');

      // Step 6: Initialize monitoring
      console.log('[EXAM_START] Step 6: Initializing monitoring...');
      if (socketRef.current) {
        socketRef.current.emit('exam-started', {
          examId,
          studentId: student,
          sessionId: newSessionId,
          timestamp: new Date().toISOString(),
        });
        console.log('[EXAM_START] ✓ Socket event emitted');
      }

      // Step 7: Enter fullscreen
      console.log('[EXAM_START] Step 7: Requesting fullscreen...');
      try {
        await document.documentElement.requestFullscreen?.();
        setIsFullscreen(true);
        console.log('[EXAM_START] ✓ Fullscreen enabled');
      } catch (fsErr) {
        console.warn('[EXAM_START] ⚠ Fullscreen request denied:', fsErr.message);
        console.warn('[EXAM_START] Continuing without fullscreen');
      }

      // Step 8: Start exam
      console.log('[EXAM_START] Step 8: Starting exam (setting phase to running)...');
      setPhase('running');
      setSessionStarting(false);
      console.log('[EXAM_START] ========== Exam Started Successfully ==========');
      
    } catch (err) {
      console.error('[EXAM_START] ========== Exam Start FAILED ==========');
      console.error('[EXAM_START] Error type:', err?.constructor?.name);
      console.error('[EXAM_START] Error message:', err?.message);
      console.error('[EXAM_START] Error code:', err?.code);
      console.error('[EXAM_START] Full error:', err);
      
      // Classify error and provide specific message
      let userFacingError = 'Failed to start exam session. Please try again.';
      
      if (err.response) {
        const status = err.response.status;
        const data = err.response.data;
        
        console.error('[EXAM_START] Network error - HTTP', status);
        console.error('[EXAM_START] Response body:', data);
        
        if (status === 401) {
          userFacingError = 'Authentication failed: Your session has expired. Please login again.';
        } else if (status === 403) {
          userFacingError = 'Authentication failed: You do not have permission to take this exam.';
        } else if (status === 404) {
          userFacingError = 'Session creation failed: Exam or student record not found. Please contact support.';
        } else if (status === 400) {
          userFacingError = `Session creation failed: ${data?.message || 'Invalid request data.'}`;
        } else if (status === 500) {
          userFacingError = 'Server error: Could not create exam session. Please try again later.';
        } else if (status >= 500) {
          userFacingError = 'Server error: The exam service is temporarily unavailable. Please try again later.';
        } else {
          userFacingError = `Server error (${status}): ${data?.message || 'Please try again.'}`;
        }
      } else if (err.request) {
        console.error('[EXAM_START] Network error - No response from server');
        userFacingError = 'Network error: Could not reach the server. Please check your internet connection.';
      } else if (err.message?.includes('camera') || err.message?.includes('permission')) {
        console.error('[EXAM_START] Camera permission error');
        userFacingError = 'Camera unavailable: Could not access webcam. Please grant camera permission and try again.';
      }
      
      console.error('[EXAM_START] User-facing error:', userFacingError);
      setSessionError(userFacingError);
      setSessionStarting(false);
    }
  }, [examId, exam, questions]);

  // Auto-request camera permission when exam loads
  useEffect(() => {
    if (phase !== 'running') return;

    const requestPermission = async () => {
      try {
        const granted = await requestCameraPermission();
        if (!granted) {
          setCameraPermissionDenied(true);
        }
      } catch (err) {
        console.warn('Auto-permission request error:', err);
        setCameraPermissionDenied(true);
      }
    };

    requestPermission();
  }, [phase]);

  // Load exam (but don't start it yet)
  useEffect(() => {
    examAPI.getWithQuestions(examId)
      .then(r => {
        setExam(r.data.exam);
        setQuestions(r.data.questions);
        questionsRef.current = r.data.questions;
        setTimeLeft(r.data.exam.duration * 60);
        setLoading(false);
        setPhase('ready'); // 'loading' -> 'ready' (waiting for Start Exam) -> 'running'
      })
      .catch(() => navigate('/dashboard'));
  }, [examId, navigate]);

  useEffect(() => {
    const storedUser = localStorage.getItem('user');
    if (!examId || !storedUser) return;

    const user = JSON.parse(storedUser);
    if (!user?._id) return;

    // ✅ Initialize centralized Socket.IO connection
    // Uses singleton pattern - prevents duplicate connections
    // Auto-reconnects on disconnect with exponential backoff
    const token = localStorage.getItem('token');
    
    (async () => {
      try {
        // Note: useSocket hook handles connection setup in ExamPage component
        // This entire useEffect will be replaced with useSocket hook pattern
      } catch (error) {
        console.error('[EXAM_PAGE] Socket setup error:', error);
      }
    })();

  }, [examId]);

  // ✅ Setup centralized Socket.IO connection with useSocket hook
  const token = localStorage.getItem('token');
  const storedUser = localStorage.getItem('user');
  const user = storedUser ? JSON.parse(storedUser) : null;
  const { emit, on, joinRoom, isConnected } = useSocket(token, user?._id);

  // ✅ Setup socket event listeners when socket connects
  // Listen for exam session acknowledgment from teacher
  useEffect(() => {
    if (!isConnected) return;

    // ✅ Listen for exam-started-ack: Teacher started the exam, server returns sessionId
    const cleanupAck = on('exam-started-ack', (payload) => {
      if (payload?.sessionId) {
        console.log('[EXAM_PAGE] Received exam start ack, sessionId:', payload.sessionId);
        setSessionId(payload.sessionId);
      }
    });

    // ✅ Listen for session-ended: Teacher ended exam or student eliminated
    const cleanupEnded = on('session-ended', (payload) => {
      // Prevent duplicate submission if already submitted
      if (submittedRef.current) return;
      if (!payload || payload.studentId !== user?._id) return;
      if (payload.examId !== examId) return;

      submittedRef.current = true;
      setPhase('submitted');
      setResult({
        autoSubmitted: true,
        alreadySubmitted: false,
        submittedAt: payload.timestamp || new Date().toISOString(),
      });
      setSubmitMessage(
        payload.endType === 'eliminated'
          ? 'Exam ended by teacher: eliminated.'
          : 'Exam session terminated by teacher.'
      );
      if (document.fullscreenElement) document.exitFullscreen?.();
    });

    // ✅ Listen for exam-ended event from backend
    const cleanupExamEnded = on('exam-ended', (payload) => {
      console.log('[EXAM_PAGE] Exam ended event received:', payload);
      if (payload?.examId === examId && !submittedRef.current) {
        submittedRef.current = true;
        setPhase('submitted');
        setResult({
          autoSubmitted: true,
          alreadySubmitted: false,
          submittedAt: payload.timestamp || new Date().toISOString(),
        });
        setSubmitMessage('Exam ended by system.');
      }
    });

    // ✅ Listen for violations detected by teacher dashboard
    const cleanupViolation = on('violation-detected', (data) => {
      console.log('[EXAM_PAGE] Violation detected:', data);
      // Update violation state for UI feedback
      if (data?.examId === examId) {
        setViolations(prev => [...(Array.isArray(prev) ? prev : []), data].slice(-MAX_VIOLATIONS));
      }
    });

    // Cleanup all listeners on unmount or when dependencies change
    return () => {
      cleanupAck?.();
      cleanupEnded?.();
      cleanupExamEnded?.();
      cleanupViolation?.();
    };

  }, [isConnected, on, examId, user?._id]);

  // ✅ Join exam room when exam starts
  useEffect(() => {
    if (!isConnected || !examId || !user?._id || phase !== 'running') return;

    console.log('[EXAM_PAGE] Joining exam room:', examId);
    joinRoom(`exam-${examId}`);
    joinRoom(`user-${user._id}`);

    // Emit join-exam event to notify backend
    emit('join-exam', {
      examId,
      userId: user._id,
      role: 'student',
    });

  }, [isConnected, examId, user?._id, phase, joinRoom, emit]);

  // Timer
  // eslint-disable-next-line no-use-before-define
  useEffect(() => {
    if (phase !== 'running' || timeLeft <= 0) return;
    if (timeLeft === 0) { handleSubmit(true); return; }
    const timer = setInterval(() => setTimeLeft(t => {
      if (t <= 1) { clearInterval(timer); handleSubmit(true); return 0; }
      return t - 1;
    }), 1000);
    return () => clearInterval(timer);
  }, [phase, timeLeft, handleSubmit]);

  // Fullscreen status tracking
  useEffect(() => {
    const onFSChange = () => {
      const isFS = !!document.fullscreenElement;
      setIsFullscreen(isFS);
      if (!isFS && phase === 'running') {
        triggerViolation('fullscreen_exit', 'Fullscreen mode exited').catch(() => {});
      }
    };
    document.addEventListener('fullscreenchange', onFSChange);
    return () => document.removeEventListener('fullscreenchange', onFSChange);
  }, [phase, triggerViolation]);

  // Tab switching detection
  // eslint-disable-next-line no-use-before-define
  useEffect(() => {
    const onVisChange = () => {
      if (document.hidden && phase === 'running') {
        triggerViolation('tab_switch', 'Tab switched or window minimized').catch(() => {});
      }
    };
    const onBlur = () => {
      if (phase === 'running') triggerViolation('tab_switch', 'Window focus lost').catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisChange);
    window.addEventListener('blur', onBlur);
    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('blur', onBlur);
    };
  }, [phase, triggerViolation]);

  // Prevent navigation / refresh
  useEffect(() => {
    const onBeforeUnload = e => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  const handleAnswer = (questionId, optionIndex) => {
    setAnswers(a => {
      const updated = { ...a, [questionId]: optionIndex };
      answersRef.current = updated;
      return updated;
    });
  };

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const answeredCount = Object.keys(answers).length;
  const progress = questions.length ? (answeredCount / questions.length) * 100 : 0;
  const isCritical = timeLeft < 60;
  const q = questions[currentQ];

  if (loading) return (
    <div className="min-h-screen bg-surface-900 flex items-center justify-center">
      <div className="w-10 h-10 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  // Show ready screen with Start Exam button
  if (phase === 'ready') {
    return (
      <div className="min-h-screen bg-surface-900 flex items-center justify-center px-4">
        <div className="glass-card max-w-2xl w-full p-8">
          <div className="mb-8">
            <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white font-bold mb-4">EX</div>
            <h1 className="text-3xl font-bold text-white mb-2">{exam?.title}</h1>
            <p className="text-slate-400">{exam?.description}</p>
          </div>

          <div className="grid grid-cols-2 gap-4 mb-8 p-4 bg-surface-800/50 rounded-lg">
            <div>
              <p className="text-xs text-slate-400 mb-1">Duration</p>
              <p className="text-lg font-semibold text-white">{exam?.duration} minutes</p>
            </div>
            <div>
              <p className="text-xs text-slate-400 mb-1">Questions</p>
              <p className="text-lg font-semibold text-white">{questions.length}</p>
            </div>
            <div>
              <p className="text-xs text-slate-400 mb-1">Passing Score</p>
              <p className="text-lg font-semibold text-white">{exam?.passingScore || 'N/A'}%</p>
            </div>
            <div>
              <p className="text-xs text-slate-400 mb-1">Status</p>
              <p className="text-lg font-semibold text-emerald-400">Ready to Start</p>
            </div>
          </div>

          <div className="mb-6 p-4 bg-blue-500/10 border border-blue-500/30 rounded-lg">
            <p className="text-sm text-blue-300">
              <span className="font-semibold">📋 Important:</span> This exam requires camera proctoring. Your webcam will be monitored during the exam.
            </p>
          </div>

          {sessionError && (
            <div className="mb-6 p-4 bg-red-500/10 border border-red-500/30 rounded-lg">
              <p className="text-sm text-red-300">
                <span className="font-semibold">❌ Error:</span> {sessionError}
              </p>
            </div>
          )}

          <div className="flex gap-3">
            <button
              onClick={() => navigate('/dashboard')}
              disabled={sessionStarting}
              className="flex-1 px-6 py-3 rounded-lg border border-slate-600 text-slate-300 hover:border-slate-500 hover:text-white disabled:opacity-50 transition-colors font-semibold"
            >
              Cancel
            </button>
            <button
              onClick={handleStartExam}
              disabled={sessionStarting || !exam || questions.length === 0}
              className="flex-1 px-6 py-3 rounded-lg btn-primary font-semibold disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {sessionStarting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Starting…
                </>
              ) : (
                <>▶ Start Exam</>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen bg-surface-900 exam-mode ${flashWarning ? 'violation-flash' : ''}`}>
      {/* Header bar */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-surface-800/95 backdrop-blur border-b border-white/5 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white font-bold text-xs">EX</div>
            <span className="text-white font-semibold text-sm hidden md:block">{exam?.title}</span>
          </div>
          <div className="text-slate-400 text-xs">Q {currentQ + 1} / {questions.length}</div>
        </div>

        <div className="flex items-center gap-4">
          {/* Violation indicator */}
          {violationCount > 0 && (
            <div className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold ${
              violationCount >= 2 ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
            }`}>
              ⚠ {violationCount}/{MAX_VIOLATIONS} warnings
            </div>
          )}

          {/* Timer */}
          <div className={`font-mono text-2xl font-bold ${isCritical ? 'timer-critical' : 'text-white'}`}>
            {formatTime(timeLeft)}
          </div>

          {/* Fullscreen */}
          {!isFullscreen && (
            <button onClick={enterFullscreen} className="text-xs text-cyan-400 hover:text-cyan-300 border border-cyan-500/20 px-3 py-1.5 rounded-lg transition-colors">
              ⛶ Fullscreen
            </button>
          )}

          {/* Submit */}
          <button
            onClick={() => {
              if (phase !== 'running' || submittedRef.current) return;
              handleSubmit(false);
            }}
            disabled={submitting || phase !== 'running' || submittedRef.current}
            className="btn-primary px-4 py-2 text-sm rounded-lg"
          >
            {phase === 'submitted' || submittedRef.current ? 'Submitted' : submitting ? 'Submitting...' : 'Submit Exam'}
          </button>
          {submitMessage && phase !== 'submitted' && (
            <p className="text-xs text-slate-400 mt-2">
              {submitMessage}
            </p>
          )}
        </div>
      </header>

      {/* Violation message */}
      {violationMsg && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 animate-slide-up">
          <div className="bg-red-900/90 border border-red-500/50 text-red-300 px-6 py-3 rounded-xl text-sm font-semibold backdrop-blur shadow-lg shadow-red-900/50">
            {violationMsg}
          </div>
        </div>
      )}

      {phase === 'submitted' && result && (
        <div className="pt-28 pb-8 px-4 md:px-8 max-w-7xl mx-auto">
          <div className="glass-card p-6">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-white">Exam Submitted</h2>
                <p className="text-slate-400 text-sm mt-1">
                  {result.alreadySubmitted
                    ? 'Submission updated. Showing the latest result.'
                    : result.autoSubmitted
                    ? 'Auto-submitted due to excessive warnings.'
                    : 'You submitted the exam successfully.'}
                </p>
                {(result.autoSubmitted || result.alreadySubmitted) && (
                  <p className="mt-2 text-xs text-amber-200">
                    {result.alreadySubmitted
                      ? 'Your latest score has been recorded.'
                      : 'This exam was auto-submitted because you exceeded the allowed number of warnings.'}
                  </p>
                )}
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                {submitError ? (
                  <button
                    onClick={() => handleSubmit(result?.autoSubmitted)}
                    disabled={submitting}
                    className="btn-primary px-4 py-2 text-sm rounded-lg"
                  >
                    Retry submit
                  </button>
                ) : (
                  <button
                    onClick={() => navigate(`/result/${result._id}`)}
                    className="btn-primary px-4 py-2 text-sm rounded-lg"
                  >
                    View full result
                  </button>
                )}
                <button
                  onClick={() => navigate('/dashboard')}
                  className="px-4 py-2 text-sm rounded-lg border border-white/10 text-slate-200 hover:bg-white/5"
                >
                  Back to dashboard
                </button>
              </div>
            </div>

            <div className="grid gap-4 grid-cols-1 md:grid-cols-3 mt-6">
              <div className="bg-surface-800/50 border border-white/10 rounded-lg p-4">
                <div className="text-xs text-slate-400 uppercase tracking-wider">Score</div>
                <div className="text-3xl font-bold text-white mt-2">
                  {result.score} / {result.totalMarks}
                </div>
              </div>
              <div className="bg-surface-800/50 border border-white/10 rounded-lg p-4">
                <div className="text-xs text-slate-400 uppercase tracking-wider">Percentage</div>
                <div className="text-3xl font-bold text-white mt-2">
                  {result.percentage}%
                </div>
              </div>
              <div className="bg-surface-800/50 border border-white/10 rounded-lg p-4">
                <div className="text-xs text-slate-400 uppercase tracking-wider">Status</div>
                <div className={`text-3xl font-bold mt-2 ${result.passed ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {result.passed ? 'Passed' : 'Failed'}
                </div>
              </div>
            </div>

            {submitMessage && (
              <div className="mt-6 text-sm text-slate-300">
                {submitMessage}
              </div>
            )}
          </div>
        </div>
      )}

      {phase !== 'submitted' && (
        <div className="pt-20 pb-8 px-4 md:px-8 max-w-7xl mx-auto">
          <div className="grid md:grid-cols-4 gap-6">
            {/* Main exam area */}
            <div className="md:col-span-3 space-y-6">
            {/* Progress */}
            <div className="glass-card p-4">
              <div className="flex justify-between text-xs text-slate-400 mb-2">
                <span>{answeredCount} answered</span>
                <span>{questions.length - answeredCount} remaining</span>
              </div>
              <div className="h-1.5 bg-surface-600 rounded-full overflow-hidden">
                <div className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 rounded-full transition-all"
                  style={{ width: `${progress}%` }} />
              </div>
            </div>

            {/* Question */}
            {q && (
              <div className="glass-card p-8 animate-fade-in">
                <div className="flex items-start gap-4 mb-8">
                  <span className="text-xs font-mono font-bold text-cyan-400 bg-cyan-500/10 px-2 py-1 rounded mt-0.5">Q{currentQ + 1}</span>
                  <h2 className="text-xl text-white font-medium leading-relaxed">{q.question}</h2>
                </div>

                <div className="space-y-3">
                  {q.options?.map((option, idx) => (
                    <label
                      key={idx}
                      className={`flex items-center gap-4 p-5 rounded-xl border cursor-pointer transition-all group ${
                        answers[q._id] === idx
                          ? 'bg-cyan-500/15 border-cyan-500/50 text-white'
                          : 'bg-surface-700/50 border-white/5 text-slate-300 hover:border-cyan-500/20 hover:bg-surface-700'
                      }`}
                    >
                      <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${
                        answers[q._id] === idx ? 'border-cyan-500 bg-cyan-500' : 'border-slate-600 group-hover:border-slate-400'
                      }`}>
                        {answers[q._id] === idx && <div className="w-2 h-2 rounded-full bg-white" />}
                      </div>
                      <input type="radio" name={`q-${q._id}`} className="hidden"
                        checked={answers[q._id] === idx}
                        onChange={() => handleAnswer(q._id, idx)} />
                      <span className="leading-relaxed">{option}</span>
                      <span className="ml-auto text-xs text-slate-500 font-mono shrink-0">
                        {String.fromCharCode(65 + idx)}
                      </span>
                    </label>
                  ))}
                </div>

                <div className="flex justify-between mt-8">
                  <button onClick={() => setCurrentQ(Math.max(0, currentQ - 1))}
                    disabled={currentQ === 0}
                    className="px-6 py-2.5 bg-surface-600 hover:bg-surface-500 disabled:opacity-30 text-white text-sm rounded-lg transition-colors">
                    ← Previous
                  </button>
                  <button onClick={() => setCurrentQ(Math.min(questions.length - 1, currentQ + 1))}
                    disabled={currentQ === questions.length - 1}
                    className="px-6 py-2.5 btn-primary text-sm rounded-lg">
                    Next →
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Sidebar */}
          <div className="space-y-4">
            {/* Front Webcam */}
            <div className="glass-card p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="text-sm font-semibold text-slate-200">Front Camera</div>
                <div className="text-xs text-slate-400">Laptop Webcam</div>
              </div>
              <div className="rounded overflow-hidden">
                <WebcamMonitor 
                  onViolation={triggerViolation} 
                  active={phase === 'running'}
                  permissionDenied={cameraPermissionDenied}
                  onRetryPermission={handleRetryPermission}
                  permissionLoading={permissionLoading}
                />
              </div>
            </div>

            {/* Side Camera - MJPEG Stream */}
            <div className="glass-card p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="text-sm font-semibold text-slate-200">Side Camera</div>
                {/* ✅ Show status indicator */}
                <div className={`text-xs px-2 py-1 rounded-full ${
                  sideCameraActive 
                    ? 'bg-emerald-500/20 text-emerald-400 font-medium' 
                    : 'text-slate-400'
                }`}>
                  {sideCameraActive ? '🟢 LIVE' : 'IP/Mobile Stream'}
                </div>
              </div>
              <div className="rounded overflow-hidden bg-surface-800" style={{ height: '320px' }}>
                <SideCameraStream 
                  // ✅ NEW: Callback when camera successfully connects or disconnects
                  onConnected={handleSideCameraConnection}
                  onStreamChange={(url) => localStorage.setItem('sideCameraUrl', url)}
                  defaultUrl={localStorage.getItem('sideCameraUrl') || ''}
                  width={400}
                  height={300}
                  label="Side Camera"
                />
              </div>
              <p className="text-xs text-slate-400 mt-2">
                ✓ Use URL format: <code className="bg-surface-700 px-1.5 py-0.5 rounded text-cyan-300">http://192.168.1.71:8080/video</code>
              </p>
            </div>

            {/* Question navigator */}
            <div className="glass-card p-4">
              <p className="text-xs text-slate-400 mb-3 font-semibold uppercase tracking-wider">Questions</p>
              <div className="grid grid-cols-5 gap-1.5">
                {questions.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setCurrentQ(i)}
                    className={`aspect-square rounded text-xs font-semibold transition-all ${
                      i === currentQ
                        ? 'bg-cyan-500 text-white'
                        : answers[questions[i]._id] !== undefined
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        : 'bg-surface-700 text-slate-400 hover:bg-surface-600'
                    }`}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
              <div className="flex gap-3 mt-3 text-xs text-slate-500">
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-cyan-500 inline-block" /> Current</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-emerald-500/40 inline-block" /> Answered</span>
              </div>
            </div>

            {/* Violations log */}
            {violations.length > 0 && (
              <div className="glass-card p-4">
                <p className="text-xs text-red-400 mb-3 font-semibold uppercase tracking-wider">⚠ Violations ({violations.length})</p>
                <div className="space-y-1.5 max-h-32 overflow-y-auto no-scroll">
                  {violations.map((v, i) => (
                    <div key={i} className="text-xs text-slate-500 font-mono flex gap-2">
                      <span className="text-red-400 shrink-0">{String(i + 1).padStart(2, '0')}</span>
                      <span>{v.type}</span>
                    </div>
                  ))}
                </div>
                {violationCount >= MAX_VIOLATIONS - 1 && (
                  <div className="mt-2 text-xs text-red-400 font-semibold">
                    ⚠ Auto-submit on next violation!
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Phone Camera Connection Modal removed: Only using laptop webcam for exam */}

      {/* WebRTC Camera Streaming - Hidden Background Stream to Teacher */}
      {sessionId && user?._id && phase === 'running' && (
        <MobileWebRTCCapture
          examId={examId}
          studentId={user._id}
          socketService={socketService}
          onConnected={() => console.log('[EXAM] WebRTC streaming started to teacher')}
          onError={(err) => console.error('[EXAM] WebRTC streaming error:', err)}
        />
      )}

      {/* QR Code Mobile Pairing Modal */}
    </div>
  );
}
