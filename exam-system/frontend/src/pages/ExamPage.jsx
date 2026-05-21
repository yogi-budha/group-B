import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { examAPI, resultAPI, proctoringAPI } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import WebcamMonitor from '../components/WebcamMonitor';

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
  const questionsRef = useRef([]);

  const startTimeRef = useRef(Date.now());
  const violationCooldowns = useRef({});
  const submittedRef = useRef(false);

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
      leaving_seat: '⚠ Side camera reports seat vacated.'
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

  // Fullscreen helper
  const enterFullscreen = useCallback(() => {
    document.documentElement.requestFullscreen?.()
      .then(() => setIsFullscreen(true))
      .catch(() => {});
  }, []);

  // Load exam
  useEffect(() => {
    examAPI.getWithQuestions(examId)
      .then(r => {
        setExam(r.data.exam);
        setQuestions(r.data.questions);
        questionsRef.current = r.data.questions;
        setTimeLeft(r.data.exam.duration * 60);
        setLoading(false);
        setPhase('running');

        // attempt to go full-screen when exam starts (user gesture may be needed)
        enterFullscreen();
      })
      .catch(() => navigate('/dashboard'));
  }, [examId, navigate, enterFullscreen]);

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
        triggerViolation('fullscreen_exit', 'Fullscreen mode exited');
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
        triggerViolation('tab_switch', 'Tab switched or window minimized');
      }
    };
    const onBlur = () => {
      if (phase === 'running') triggerViolation('tab_switch', 'Window focus lost');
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
            {/* Webcam */}
            <div className="glass-card p-4">
              <div className="flex items-center justify-between mb-2">
                <div className="text-sm font-semibold text-slate-200">Camera Sources</div>
                <div className="text-xs text-slate-400">Dual-camera</div>
              </div>
              <div className="flex gap-2 items-center">
                <input
                  type="text"
                  placeholder="Side camera URL (e.g. http://192.168.1.10:4747/video)"
                  className="flex-1 p-2 rounded bg-surface-700 border border-white/5 text-sm text-slate-300"
                  defaultValue={localStorage.getItem('sideCameraUrl') || ''}
                  onBlur={(e) => localStorage.setItem('sideCameraUrl', e.target.value)}
                />
                <button
                  onClick={() => window.location.reload()}
                  className="px-3 py-2 text-xs bg-cyan-500 rounded text-white"
                >
                  Apply
                </button>
              </div>
              <div className="mt-3">
                <WebcamMonitor onViolation={triggerViolation} active={phase === 'running'} sideCameraUrl={localStorage.getItem('sideCameraUrl') || ''} />
              </div>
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
    </div>
  );
}
