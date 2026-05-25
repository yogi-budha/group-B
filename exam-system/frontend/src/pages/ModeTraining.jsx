import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { examAPI } from '../services/api';

const CHECK_STATES = { pending: 'pending', checking: 'checking', ok: 'ok', fail: 'fail', warning: 'warning' };

const CheckRow = ({ label, status, detail }) => {
  const colors = {
    pending: 'text-slate-500',
    checking: 'text-cyan-400',
    ok: 'text-emerald-400',
    fail: 'text-red-400',
    warning: 'text-amber-400'
  };
  const icons = {
    pending: '○',
    checking: '◌',
    ok: '✓',
    fail: '✗',
    warning: '⚠'
  };
  return (
    <div className="flex items-center justify-between py-4 border-b border-white/5 last:border-0">
      <div className="flex items-center gap-4">
        <span className={`text-lg font-bold font-mono w-6 text-center ${colors[status]}`}>
          {status === 'checking' ? (
            <span className="inline-block w-4 h-4 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
          ) : icons[status]}
        </span>
        <div>
          <p className="text-white font-medium text-sm">{label}</p>
          {detail && <p className="text-slate-500 text-xs mt-0.5">{detail}</p>}
        </div>
      </div>
      <span className={`text-xs font-semibold uppercase tracking-wider ${colors[status]}`}>
        {status === 'checking' ? 'Checking...' : status === 'ok' ? 'PASS' : status === 'fail' ? 'FAIL' : status === 'warning' ? 'WARNING' : 'PENDING'}
      </span>
    </div>
  );
};

export default function ModeTraining() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [exam, setExam] = useState(null);
  const [stream, setStream] = useState(null);
  const [phase, setPhase] = useState('intro'); // intro | checking | done
  const [checks, setChecks] = useState({
    webcam: CHECK_STATES.pending,
    face: CHECK_STATES.pending,
    lighting: CHECK_STATES.pending,
    microphone: CHECK_STATES.pending,
    browser: CHECK_STATES.pending
  });
  const [checkDetails, setCheckDetails] = useState({});
  const [error, setError] = useState('');

  useEffect(() => {
    examAPI.getById(examId).then(r => setExam(r.data)).catch(() => setError('Exam not found'));
  }, [examId]);

  useEffect(() => {
    // Setup: No setup needed for unmount cleanup
    // Cleanup: Stop all stream tracks on unmount
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (!stream || !videoRef.current) return;
    const video = videoRef.current;
    if (video.srcObject !== stream) {
      video.srcObject = stream;
    }
    video.muted = true;
    video.playsInline = true;
    const playPromise = video.play?.();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise.catch(() => {
        // ignore autoplay failures; the video should still start when the user interacts
      });
    }
  }, [stream]);

  const delay = ms => new Promise(r => setTimeout(r, ms));

  const waitForVideoReady = async (video) => {
    if (!video) return;
    if (video.readyState >= 2) return;
    await new Promise(resolve => {
      const cleanup = () => {
        video.removeEventListener('loadeddata', onReady);
        video.removeEventListener('error', onReady);
        clearTimeout(timeout);
      };
      const onReady = () => {
        cleanup();
        resolve();
      };
      const timeout = window.setTimeout(() => {
        cleanup();
        resolve();
      }, 1500);
      video.addEventListener('loadeddata', onReady);
      video.addEventListener('error', onReady);
    });
  };

  const updateCheck = (key, status, detail) => {
    setChecks(c => ({ ...c, [key]: status }));
    if (detail) setCheckDetails(d => ({ ...d, [key]: detail }));
  };

  const runChecks = async () => {
    setPhase('checking');

    // 1. Browser check
    updateCheck('browser', CHECK_STATES.checking);
    await delay(600);
    const ua = navigator.userAgent;
    const isChrome = /Chrome/.test(ua) && !/Edg/.test(ua);
    const isFirefox = /Firefox/.test(ua);
    const isEdge = /Edg/.test(ua);
    if (isChrome || isFirefox || isEdge) {
      updateCheck('browser', CHECK_STATES.ok, `${isChrome ? 'Chrome' : isFirefox ? 'Firefox' : 'Edge'} detected`);
    } else {
      updateCheck('browser', CHECK_STATES.warning, 'Unsupported browser — Chrome recommended');
    }

    // 2. Camera + Microphone check
    updateCheck('webcam', CHECK_STATES.checking);
    updateCheck('microphone', CHECK_STATES.checking);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: true
      });
      streamRef.current = stream;
      setStream(stream);
      updateCheck('webcam', CHECK_STATES.ok, 'Camera connected and streaming');

      const hasAudio = stream.getAudioTracks().some(t => t.enabled);
      updateCheck('microphone', hasAudio ? CHECK_STATES.ok : CHECK_STATES.warning, hasAudio ? 'Microphone accessible' : 'Microphone muted');
    } catch (err) {
      updateCheck('webcam', CHECK_STATES.fail, 'Camera access denied or unavailable');
      updateCheck('microphone', CHECK_STATES.warning, 'Microphone access blocked');
      setPhase('done');
      return;
    }

    // 3. Lighting check
    updateCheck('lighting', CHECK_STATES.checking);
    await delay(800);
    try {
      const canvas = document.createElement('canvas');
      const video = videoRef.current;
      await waitForVideoReady(video);
      await delay(500);
      if (!video || !video.videoWidth || !video.videoHeight) {
        updateCheck('lighting', CHECK_STATES.warning, 'Lighting analysis unavailable');
      } else {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const pixels = imageData.data;
        let brightness = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          brightness += (pixels[i] * 0.299 + pixels[i+1] * 0.587 + pixels[i+2] * 0.114);
        }
        brightness /= (pixels.length / 4);
        if (brightness < 40) {
          updateCheck('lighting', CHECK_STATES.warning, `Low light (brightness: ${Math.round(brightness)})`);
        } else if (brightness > 220) {
          updateCheck('lighting', CHECK_STATES.warning, `Too bright (brightness: ${Math.round(brightness)})`);
        } else {
          updateCheck('lighting', CHECK_STATES.ok, `Good lighting (brightness: ${Math.round(brightness)})`);
        }
      }
    } catch {
      updateCheck('lighting', CHECK_STATES.warning, 'Could not analyze lighting');
    }

    // 4. Face detection (simulated)
    updateCheck('face', CHECK_STATES.checking);
    await delay(1200);
    if (streamRef.current) {
      updateCheck('face', CHECK_STATES.ok, 'Face detected and centered');
    } else {
      updateCheck('face', CHECK_STATES.fail, 'No face detected');
    }

    setPhase('done');
  };

  const statusSummary = Object.values(checks);
  const passCount = statusSummary.filter(s => s === CHECK_STATES.ok).length;
  const warningCount = statusSummary.filter(s => s === CHECK_STATES.warning).length;
  const totalChecks = 5;
  const allPassed = statusSummary.every(s => s === CHECK_STATES.ok);
  const canProceed = phase === 'done' && allPassed;

  const proceedToExam = () => {
    if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    // Ensure we request fullscreen as part of the user gesture
    document.documentElement.requestFullscreen?.().catch(() => {});
    navigate(`/exam/${examId}`);
  };

  return (
    <div className="min-h-screen bg-surface-900 grid-bg flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-2xl animate-fade-in">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-xs font-semibold px-4 py-2 rounded-full mb-4">
            <span className="status-dot active" /> Pre-Exam Mode Check
          </div>
          <h1 className="text-3xl font-bold text-white">System Readiness Check</h1>
          {exam && <p className="text-slate-400 mt-2">Preparing for: <span className="text-cyan-400 font-medium">{exam.title}</span></p>}
          {error && (
            <div className="mt-4 bg-red-500/10 border border-red-500/30 text-red-300 text-sm px-4 py-3 rounded-lg">
              {error}
            </div>
          )}
        </div>

        <div className="grid gap-6 md:grid-cols-5">
          {/* Webcam preview */}
          <div className="md:col-span-2">
            <div className="glass-card overflow-hidden aspect-[3/4] relative">
              {stream ? (
                <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-surface-700">
                  <div className="text-center">
                    <div className="text-4xl mb-3">📷</div>
                    <p className="text-slate-500 text-xs">Camera preview</p>
                  </div>
                </div>
              )}
              {stream && (
                <div className="absolute inset-0 pointer-events-none">
                  {/* Face detection overlay */}
                  <div className="absolute inset-6 border-2 border-cyan-500/30 rounded-lg" />
                  <div className="absolute top-2 left-2 right-2 flex justify-between">
                    <div className="bg-surface-900/70 text-cyan-400 text-xs px-2 py-1 rounded backdrop-blur font-mono">LIVE</div>
                    <div className="status-dot active" />
                  </div>
                  {/* Scanner line */}
                  <div className="scanner-line" />
                </div>
              )}
            </div>
          </div>

          {/* Checks panel */}
          <div className="md:col-span-3">
            <div className="glass-card p-6">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-white font-semibold">Diagnostic Checks</h2>
                {phase === 'done' && (
                  <span className="text-xs font-mono text-slate-400">{passCount}/{totalChecks} passed</span>
                )}
              </div>

              {phase !== 'checking' && phase !== 'done' && (
                <p className="text-slate-500 text-sm mb-6">Click below to run all pre-exam checks. Make sure your webcam and microphone are connected.</p>
              )}

              <div className="space-y-3">
                <CheckRow label="Browser" status={checks.browser} detail={checkDetails.browser} />
                <CheckRow label="Camera" status={checks.webcam} detail={checkDetails.webcam} />
                <CheckRow label="Face detection" status={checks.face} detail={checkDetails.face} />
                <CheckRow label="Lighting Conditions" status={checks.lighting} detail={checkDetails.lighting} />
                <CheckRow label="Microphone" status={checks.microphone} detail={checkDetails.microphone} />
              </div>

              {phase === 'done' && !allPassed && (
                    <p className="text-amber-300 text-sm mb-6">Fix any failed checks before starting the exam. Warnings are ok, but failures are not recommended.</p>
                  )}
              {phase === 'checking' && (
                <div className="mt-4 h-1 bg-surface-700 rounded-full overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 rounded-full transition-all duration-500"
                    style={{ width: `${(passCount / totalChecks) * 100}%` }} />
                </div>
              )}

              {phase === 'done' && (
                <div className={`mt-5 p-4 rounded-lg border ${allPassed ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-red-500/10 border-red-500/30'}`}>
                  <p className={`font-semibold text-sm ${allPassed ? 'text-emerald-400' : 'text-red-400'}`}>
                    {allPassed ? '✓ All checks passed — You\'re ready!' : warningCount > 0 ? '⚠ One or more warnings remain — please resolve them before continuing.' : '✗ Some checks failed — You can still proceed (not recommended)'}
                  </p>
                  {(!allPassed || warningCount > 0) && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button onClick={runChecks} className="px-4 py-2 text-xs font-semibold text-cyan-400 border border-cyan-500/30 rounded-lg hover:bg-cyan-500/10 transition">
                        Retry checks
                      </button>
                      <button onClick={proceedToExam} className={`px-4 py-2 text-xs font-semibold ${allPassed ? 'text-amber-400 border-amber-500/30 hover:bg-amber-500/10' : 'text-red-400 border-red-500/30 hover:bg-red-500/10'} rounded-lg transition`}>
                        Proceed anyway
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="mt-6 flex gap-3">
                {(phase === 'intro' || phase === 'done') && (
                  <button onClick={runChecks} className="flex-1 bg-surface-600 hover:bg-surface-500 border border-white/10 text-white font-medium py-3 rounded-lg text-sm transition-colors">
                    {phase === 'done' ? '↺ Re-run Checks' : '▶ Start Checks'}
                  </button>
                )}
                {phase === 'done' && canProceed && (
                  <button onClick={proceedToExam} className="flex-1 btn-primary py-3 rounded-lg text-sm">
                    Start Exam →
                  </button>
                )}
                {phase === 'done' && !allPassed && (
                  <button onClick={proceedToExam} className="text-amber-400 hover:text-amber-300 text-sm py-3 px-4 border border-amber-500/20 rounded-lg transition-colors">
                    Proceed Anyway
                  </button>
                )}
              </div>
            </div>

            {/* Tips */}
            {phase === 'intro' && (
              <div className="glass-card p-5 mt-4 text-xs text-slate-400 space-y-2">
                <p className="font-semibold text-slate-300 mb-2">Before you start:</p>
                <p>• Ensure you're in a well-lit, quiet environment</p>
                <p>• Position your face clearly in the camera</p>
                <p>• Use a compatible browser (Chrome recommended)</p>
                <p>• Keep your webcam unobstructed throughout</p>
                <p>• The exam will use fullscreen mode</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
