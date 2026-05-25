import React, { useState, useEffect } from 'react';
import { examAPI, eventAPI, evidenceAPI, warningAPI, examSessionAPI, violationAPI } from '../services/api';
import { useSocket } from '../hooks/useSocket';
import SideCameraStream from './SideCameraStream';
import TeacherWebRTCStreamViewer from './TeacherWebRTCStreamViewer';
import socketService from '../services/socketService';

const getStatusColor = (status) => {
  switch (status) {
    case 'Normal':
      return 'emerald';
    case 'Warning':
      return 'amber';
    case 'Suspicious':
      return 'orange';
    case 'Eliminated':
      return 'red';
    default:
      return 'slate';
  }
};

const getStatusBgClass = (status) => {
  const color = getStatusColor(status);
  const map = {
    emerald: 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400',
    amber: 'bg-amber-500/10 border-amber-500/20 text-amber-400',
    orange: 'bg-orange-500/10 border-orange-500/20 text-orange-400',
    red: 'bg-red-500/10 border-red-500/20 text-red-400',
    slate: 'bg-slate-500/10 border-slate-500/20 text-slate-400',
  };
  return map[color];
};

// Live Monitoring Panel
const LiveMonitoring = ({ exams, activeExamId, setActiveExamId, sessions, violations, selectedSessionId, onSelectSession }) => {
  const activeSessions = activeExamId ? sessions.filter(s => s.examId === activeExamId && s.sessionStatus === 'active') : [];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold text-white">Live Monitoring</h3>
        <div className="text-xs text-slate-400">
          {activeSessions.length} students active
        </div>
      </div>

      {/* Exam Selector */}
      <div className="glass-card p-4">
        <label className="text-xs text-slate-400 block mb-2">Select Exam</label>
        <select
          value={activeExamId}
          onChange={(e) => setActiveExamId(e.target.value)}
          className="w-full bg-surface-800 border border-white/10 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-cyan-500"
        >
          <option value="">-- Select an exam --</option>
          {exams.map(exam => (
            <option key={exam._id} value={exam._id}>
              {exam.title}
            </option>
          ))}
        </select>
      </div>

      {/* Active Students Grid */}
      {activeExamId && (
        <div className="glass-card p-4">
          <h4 className="text-sm font-semibold text-white mb-4">Active Students</h4>
          {activeSessions.length === 0 ? (
            <div className="text-xs text-slate-500 text-center py-8">No active sessions</div>
          ) : (
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {activeSessions.map(session => {
                // ✅ DEFENSIVE: Ensure violations is an array before filtering
                const relatedViolations = Array.isArray(violations) 
                  ? violations.filter(v => v.examId === activeExamId && v.studentId === session.studentId)
                  : [];
                const status = relatedViolations.length === 0 ? 'Normal' : 
                              relatedViolations.some(v => v.severity === 'high') ? 'Suspicious' :
                              relatedViolations.some(v => v.severity === 'medium') ? 'Warning' : 'Normal';
                const color = getStatusColor(status);
                const isSelected = selectedSessionId === session._id;

                return (
                  <button
                    type="button"
                    key={session._id}
                    onClick={() => onSelectSession(session._id)}
                    className={`w-full text-left flex items-center justify-between p-3 rounded-lg border transition ${getStatusBgClass(status)} ${isSelected ? 'ring-2 ring-cyan-400/40' : 'hover:bg-white/5'}`}
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white truncate">{session.studentId}</p>
                      <div className="flex items-center gap-2 mt-1 text-xs">
                        <span className={`inline-block w-2 h-2 rounded-full bg-${color}-400`}></span>
                        <span className={`text-${color}-400`}>{status}</span>
                        {relatedViolations.length > 0 && (
                          <span className="text-slate-500">• {relatedViolations.length} violation(s)</span>
                        )}
                      </div>
                    </div>
                    <div className="text-right ml-3">
                      <div className="text-xs text-slate-400">
                        {Math.round((new Date() - new Date(session.startTime)) / 1000 / 60)} min
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// Alert Panel
const AlertPanel = ({ violations, warnings, onClose }) => {
  // ✅ DEFENSIVE: Ensure violations and warnings are arrays before spreading
  const violationsArray = Array.isArray(violations) ? violations : [];
  const warningsArray = Array.isArray(warnings) ? warnings : [];
  
  const recentAlerts = [...violationsArray, ...warningsArray]
    .sort((a, b) => new Date(b.timestamp || b.issuedAt) - new Date(a.timestamp || a.issuedAt))
    .slice(0, 10);

  return (
    <div className="glass-card p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-white">Alerts & Warnings</h3>
        {recentAlerts.length > 0 && (
          <span className="text-xs bg-red-500/20 text-red-400 px-2 py-1 rounded-full">
            {recentAlerts.length} active
          </span>
        )}
      </div>

      {recentAlerts.length === 0 ? (
        <div className="text-xs text-slate-500 text-center py-8">No active alerts</div>
      ) : (
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {recentAlerts.map((alert, idx) => {
            const isViolation = alert.severity !== undefined && alert.eventType === undefined;
const time = new Date(isViolation ? alert.timestamp : alert.issuedAt);
  const severity = isViolation ? alert.severity : alert.severity;

            return (
              <div key={idx} className={`p-3 rounded-lg border text-xs ${getStatusBgClass(
                severity === 'high' ? 'Suspicious' : severity === 'medium' ? 'Warning' : 'Normal'
              )}`}>
                <div className="flex items-start justify-between mb-1">
                  <span className="font-medium">
                    {isViolation
                      ? alert.type || alert.event_type || 'Violation'
                      : alert.warningType || alert.type || alert.event_type || 'Warning'}
                </span>
                  <span className="text-slate-500">{time.toLocaleTimeString()}</span>
                </div>
                <p className="text-slate-300 line-clamp-2">{alert.details || alert.message}</p>
                {alert.screenshotDataUrl && (
                  <div className="mt-3 overflow-hidden rounded-lg border border-white/10 bg-black/20">
                    <img
                      src={alert.screenshotDataUrl}
                      alt="Detection screenshot"
                      className="w-full max-h-40 object-cover"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// Evidence Viewer
const EvidenceViewer = ({ evidence, selectedViolationId }) => {
  // ✅ DEFENSIVE: Ensure evidence is an array before filtering
  const evidenceArray = Array.isArray(evidence) ? evidence : [];
  const selectedEvidence = evidenceArray.filter(e => !selectedViolationId || e.violationId === selectedViolationId);

  return (
    <div className="glass-card p-4">
      <h3 className="text-lg font-bold text-white mb-4">Evidence</h3>
      
      {selectedEvidence.length === 0 ? (
        <div className="text-xs text-slate-500 text-center py-8">No evidence available</div>
      ) : (
        <div className="space-y-3 max-h-96 overflow-y-auto">
          {selectedEvidence.slice(0, 5).map(item => (
            <div key={item._id} className="p-3 rounded-lg border border-white/10 bg-surface-800/50">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  {item.evidenceType === 'screenshot' ? '📸' : '🎥'} 
                  <span className="text-sm font-medium text-white capitalize">{item.evidenceType}</span>
                </div>
                <span className="text-xs text-slate-500">
                  {new Date(item.capturedAt).toLocaleTimeString()}
                </span>
              </div>
              {item.filePath && (
                <a
                  href={`/api/evidence/${item._id}/download`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-cyan-400 hover:text-cyan-300 underline"
                >
                  Download
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// Event History
const EventHistory = ({ events, studentId }) => {
  // ✅ DEFENSIVE: Ensure events is an array before filtering
  const eventsArray = Array.isArray(events) ? events : [];
  const displayEvents = studentId 
    ? eventsArray.filter(e => e && e.studentId === studentId)
    : eventsArray;

  return (
    <div className="glass-card p-4">
      <h3 className="text-lg font-bold text-white mb-4">Event History</h3>
      
      {displayEvents.length === 0 ? (
        <div className="text-xs text-slate-500 text-center py-8">No events recorded</div>
      ) : (
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {displayEvents.slice(0, 15).map((event, idx) => (
            <div key={idx} className="p-2 rounded-lg border border-white/5 bg-surface-800/30">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">{event?.eventType || 'Unknown'}</span>
                <span className="text-xs text-slate-500">{event?.timestamp ? new Date(event.timestamp).toLocaleTimeString() : 'N/A'}</span>
              </div>
              {event?.details && (
                <p className="text-xs text-slate-400 mt-1 line-clamp-1">{event.details}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const StudentActionPanel = ({ selectedSession, ignored, onIgnore, onSendWarning, onFlag, onEliminate, onTerminate, loading, notice }) => {
  const studentName = selectedSession
    ? (typeof selectedSession.studentId === 'string' ? selectedSession.studentId : selectedSession.studentId?.name || selectedSession.studentId?._id || 'Unknown student')
    : null;

  return (
    <div className="glass-card p-4">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-lg font-bold text-white">Teacher Controls</h3>
          {selectedSession && <p className="text-xs text-slate-400">{studentName}</p>}
        </div>
      </div>

      {!selectedSession ? (
        <div className="text-xs text-slate-500">Select a student session from the list to manage actions instantly.</div>
      ) : (
        <div className="space-y-3">
          <div className="text-xs text-slate-400">Current session: <span className="text-white">{selectedSession.sessionStatus}</span></div>
          {ignored && <div className="text-xs text-amber-300">Ignored: student status will render as Normal locally until refresh.</div>}

          <button
            onClick={onIgnore}
            disabled={loading}
            className="w-full rounded-lg border border-white/10 bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
          >
            Ignore
          </button>

          <button
            onClick={onSendWarning}
            disabled={loading}
            className="w-full rounded-lg border border-white/10 bg-amber-500 px-4 py-2 text-sm font-medium text-slate-900 hover:bg-amber-400 disabled:opacity-50"
          >
            Send Warning
          </button>

          <button
            onClick={onFlag}
            disabled={loading}
            className="w-full rounded-lg border border-white/10 bg-orange-500 px-4 py-2 text-sm font-medium text-white hover:bg-orange-400 disabled:opacity-50"
          >
            Flag Student
          </button>

          <button
            onClick={onEliminate}
            disabled={loading}
            className="w-full rounded-lg border border-white/10 bg-red-500 px-4 py-2 text-sm font-medium text-white hover:bg-red-400 disabled:opacity-50"
          >
            Eliminate Student
          </button>

          <button
            onClick={onTerminate}
            disabled={loading}
            className="w-full rounded-lg border border-white/10 bg-slate-700 px-4 py-2 text-sm font-medium text-white hover:bg-slate-600 disabled:opacity-50"
          >
            Terminate Exam Session
          </button>

          {notice && <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-100">{notice}</div>}
        </div>
      )}
    </div>
  );
};

// Student Camera Viewer
const StudentCameraViewer = ({ selectedSession, studentId }) => {
  const [cameraUrl, setCameraUrl] = useState('http://192.168.1.71:8080/video');
  const [showSettings, setShowSettings] = useState(false);
  const [customUrl, setCustomUrl] = useState(cameraUrl);
  const [liveDetections, setLiveDetections] = useState({ counts: {}, predictions: [] });

  const handleSaveCamera = () => {
    setCameraUrl(customUrl);
    localStorage.setItem(`student-camera-${studentId}`, customUrl);
    setShowSettings(false);
  };

  return (
    <div className="space-y-4">
      {/* Side Camera Stream */}
      <div className="glass-card p-4">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-bold text-white">Live Camera</h3>
            {selectedSession && (
              <p className="text-xs text-slate-400">
                {typeof selectedSession.studentId === 'string' ? selectedSession.studentId : selectedSession.studentId?.name || selectedSession.studentId?._id}
              </p>
            )}
          </div>
          <button
            onClick={() => setShowSettings(!showSettings)}
            className="text-slate-400 hover:text-white text-lg transition"
          >
            ⚙️
          </button>
        </div>

        {!selectedSession ? (
          <div className="w-full aspect-video bg-surface-800/50 rounded-lg border border-white/10 flex items-center justify-center">
            <p className="text-xs text-slate-500">Select a student to view camera stream</p>
          </div>
        ) : (
          <>
            <SideCameraStream 
            defaultUrl={cameraUrl}
            width="100%"
            height="auto"
            label={`${typeof selectedSession.studentId === 'string' ? selectedSession.studentId : selectedSession.studentId?.name || 'Camera'} - Live Feed`}
            studentId={typeof selectedSession.studentId === 'string' ? selectedSession.studentId : selectedSession.studentId?._id}
            examId={selectedSession?.examId}
            detectionInterval={1000}
            confidenceThreshold={0.5}
            consecutiveConfirmations={3}
            onStreamChange={(url) => {
              setCameraUrl(url);
              localStorage.setItem(`student-camera-${studentId}`, url);
            }}
            onDetections={({ counts, predictions }) => {
              setLiveDetections({ counts, predictions });
            }}
          />

          {/* Compact detection summary */}
          <div className="mt-2 text-xs text-slate-300">
            <div>Persons: {liveDetections.counts?.person || 0} {liveDetections.counts?.person > 1 && <span className="text-amber-300">⚠</span>}</div>
            <div>Laptops: {liveDetections.counts?.laptop || 0} { ( (liveDetections.counts?.laptop || 0) + (liveDetections.counts?.tv || 0) ) > 1 && <span className="text-amber-300">⚠</span>}</div>
            <div>Phones: {liveDetections.counts?.phone || 0} {liveDetections.counts?.phone > 0 && <span className="text-red-400">🚨</span>}</div>
          </div>
          </>
        )}

        {showSettings && (
          <div className="mt-4 pt-4 border-t border-white/10 space-y-3">
            <div>
              <label className="text-xs text-slate-400 block mb-2">Camera URL</label>
              <input
                type="text"
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="http://192.168.1.71:8080/video"
                className="w-full bg-surface-800 border border-white/10 rounded px-3 py-2 text-white text-xs focus:outline-none focus:border-cyan-500"
              />
              <button
                onClick={handleSaveCamera}
                className="mt-2 w-full bg-cyan-600 hover:bg-cyan-700 text-white px-3 py-1.5 rounded text-xs transition-colors"
              >
                Save
              </button>
            </div>
          </div>
        )}
      </div>

      {/* WebRTC Mobile Camera Stream - Teacher view only */}
      {selectedSession && selectedSession.examId && (
        <TeacherWebRTCStreamViewer 
          examId={selectedSession.examId}
          studentId={selectedSession.studentId}
          socketService={socketService}
          className="col-span-1"
        />
      )}
    </div>
  );
};

// Main Teacher Dashboard
export default function TeacherLiveMonitoring() {
  const [exams, setExams] = useState([]);
  const [activeExamId, setActiveExamId] = useState('');
  const [sessions, setSessions] = useState([]);
  const [violations, setViolations] = useState([]);
  const [warnings, setWarnings] = useState([]);
  const [events, setEvents] = useState([]);
  const [evidence, setEvidence] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [ignoredSessions, setIgnoredSessions] = useState([]);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
  const [pageLoading, setPageLoading] = useState(true);
  const [refreshInterval, setRefreshInterval] = useState(3000);
  
  // ✅ Initialize centralized Socket.IO connection
  // Uses singleton pattern - prevents duplicate connections
  // useSocket hook handles connection lifecycle automatically
  const token = localStorage.getItem('token');
  const userId = localStorage.getItem('userId');
  const { emit, on, joinRoom, leaveRoom, isConnected } = useSocket(token, userId);

  // ✅ Setup admin-monitor room for real-time updates
  // Teachers join this room to receive all violations, warnings, events from all exams
  useEffect(() => {
    if (!isConnected) return;

    console.log('[TEACHER_DASHBOARD] Connected to Socket.IO, joining admin-monitor room');
    joinRoom('admin-monitor');

    // Emit custom event to notify backend that teacher joined monitoring
    emit('teacher-joined-monitoring', {
      userId,
      timestamp: new Date().toISOString(),
    });

  }, [isConnected, joinRoom, emit, userId]);

  // Fetch exams
  useEffect(() => {
    const loadExams = async () => {
      try {
        const response = await examAPI.getAll();
        setExams(response.data);
      } catch (err) {
        console.error('Failed to load exams:', err);
      }
    };
    loadExams();
  }, []);

  // ✅ Real-time violation and warning listeners
  // Violations/warnings are emitted to admin-monitor room by backend
  useEffect(() => {
    if (!isConnected) return;

    // ✅ Listen for new violations from any exam (admin-monitor room)
    const cleanupViolation = on('new-violation', (violationData) => {
      console.log('[TEACHER_DASHBOARD] New violation:', violationData);
      setViolations(prev => {
        const exists = prev.find(v => v._id === violationData._id);
        if (exists) return prev;
        return [violationData, ...prev].slice(0, 50);
      });
    });

    // ✅ Listen for new warnings from any exam (admin-monitor room)
    const cleanupWarning = on('new-warning', (warningData) => {
      console.log('[TEACHER_DASHBOARD] New warning:', warningData);
      setWarnings(prev => {
        const exists = prev.find(w => w._id === warningData._id);
        if (exists) return prev;
        return [warningData, ...prev].slice(0, 50);
      });
    });

    // ✅ Listen for exam-level events
    const cleanupExamEvent = on('exam-event', (eventData) => {
      console.log('[TEACHER_DASHBOARD] Exam event:', eventData);
      if (eventData.examId === activeExamId) {
        setEvents(prev => [eventData, ...prev].slice(0, 50));
      }
    });

    // ✅ Listen for session status changes (real-time dashboard updates)
    const cleanupSessionStatus = on('session-status-changed', (data) => {
      console.log('[TEACHER_DASHBOARD] Session status changed:', data);
      if (data.examId === activeExamId) {
        setSessions(prev =>
          prev.map(session =>
            session._id === data.sessionId
              ? { ...session, ...data.updates }
              : session
          )
        );
      }
    });

    // ✅ Listen for camera status updates (critical for monitoring)
    const cleanupCamera = on('camera-status-update', (data) => {
      console.log('[TEACHER_DASHBOARD] Camera status:', data);
      if (data.examId === activeExamId) {
        setSessions(prev =>
          prev.map(session =>
            session.studentId === data.studentId
              ? {
                  ...session,
                  [`${data.cameraType}CameraActive`]: data.isActive,
                }
              : session
          )
        );
      }
    });

    // Cleanup all listeners
    return () => {
      cleanupViolation?.();
      cleanupWarning?.();
      cleanupExamEvent?.();
      cleanupSessionStatus?.();
      cleanupCamera?.();
    };

  }, [isConnected, on, activeExamId]);

  // ✅ Join exam room when active exam changes
  useEffect(() => {
    if (!activeExamId || !isConnected) return;

    console.log(`[TEACHER_DASHBOARD] Joining exam room: exam-${activeExamId}`);
    joinRoom(`exam-${activeExamId}`);

    // Emit event to notify backend
    emit('join-exam', {
      examId: activeExamId,
      userId,
      role: 'teacher',
    });

    // Cleanup: leave room when exam changes
    return () => {
      console.log(`[TEACHER_DASHBOARD] Leaving exam room: exam-${activeExamId}`);
      leaveRoom(`exam-${activeExamId}`);
    };

  }, [activeExamId, isConnected, joinRoom, leaveRoom, emit, userId]);

  // Fetch data for active exam
  useEffect(() => {
    if (!activeExamId) return;

    const loadData = async () => {
      try {
        setPageLoading(true);
        const [sessionsRes, violationsRes, warningsRes, eventsRes, evidenceRes] = await Promise.all([
          examSessionAPI.getByExam(activeExamId),
          violationAPI.getForExam(activeExamId),
          warningAPI.getByExam(activeExamId),
          eventAPI.getByExam(activeExamId),
          evidenceAPI.getByExam(activeExamId),
        ]);

        // ✅ DEFENSIVE PROGRAMMING: Ensure all data is properly structured as arrays
        // API might return { data: [...] } or { violations: [...] } or direct array
        // We normalize all responses to ensure they're always arrays
        
        setSessions(Array.isArray(sessionsRes) ? sessionsRes : (sessionsRes?.sessions || []));
        
        // ✅ FIX: Handle violations response properly
        // Check if it's already an array, or if it's an object with a violations property
        let violationsArray = [];
        if (Array.isArray(violationsRes)) {
          violationsArray = violationsRes;
        } else if (violationsRes?.violations && Array.isArray(violationsRes.violations)) {
          violationsArray = violationsRes.violations;
        } else if (violationsRes && typeof violationsRes === 'object') {
          // If it's an object but doesn't have a violations property, try to extract array
          console.warn('[TEACHER_DASHBOARD] Unexpected violations response format:', violationsRes);
          violationsArray = [];
        }
        setViolations(violationsArray);
        
        // ✅ FIX: Handle warnings response properly
        let warningsArray = [];
        if (Array.isArray(warningsRes)) {
          warningsArray = warningsRes;
        } else if (warningsRes?.warnings && Array.isArray(warningsRes.warnings)) {
          warningsArray = warningsRes.warnings;
        } else if (warningsRes && typeof warningsRes === 'object') {
          console.warn('[TEACHER_DASHBOARD] Unexpected warnings response format:', warningsRes);
          warningsArray = [];
        }
        setWarnings(warningsArray);
        
        // ✅ FIX: Handle events response properly
        let eventsArray = [];
        if (Array.isArray(eventsRes)) {
          eventsArray = eventsRes;
        } else if (eventsRes?.events && Array.isArray(eventsRes.events)) {
          eventsArray = eventsRes.events;
        } else if (eventsRes && typeof eventsRes === 'object') {
          console.warn('[TEACHER_DASHBOARD] Unexpected events response format:', eventsRes);
          eventsArray = [];
        }
        setEvents(eventsArray);
        
        // ✅ FIX: Handle evidence response properly
        let evidenceArray = [];
        if (Array.isArray(evidenceRes)) {
          evidenceArray = evidenceRes;
        } else if (evidenceRes?.evidence && Array.isArray(evidenceRes.evidence)) {
          evidenceArray = evidenceRes.evidence;
        } else if (evidenceRes && typeof evidenceRes === 'object') {
          console.warn('[TEACHER_DASHBOARD] Unexpected evidence response format:', evidenceRes);
          evidenceArray = [];
        }
        setEvidence(evidenceArray);
        
      } catch (err) {
        console.error('[TEACHER_DASHBOARD] Failed to load exam data:', err);
        // ✅ On error, ensure all state is set to empty arrays (not undefined)
        setSessions([]);
        setViolations([]);
        setWarnings([]);
        setEvents([]);
        setEvidence([]);
      } finally {
        setPageLoading(false);
      }
    };

    loadData();
    const interval = setInterval(loadData, refreshInterval);
    return () => clearInterval(interval);
  }, [activeExamId, refreshInterval]);

  const selectedSession = sessions.find(session => session._id === selectedSessionId) || null;

  const handleSelectStudent = (sessionId) => {
    const session = sessions.find(s => s._id === sessionId);
    setSelectedSessionId(sessionId);
    setSelectedStudentId(session ? (typeof session.studentId === 'string' ? session.studentId : session.studentId?._id) : null);
    setActionNotice('');
  };

  const handleIgnoreSession = () => {
    if (!selectedSessionId) return;
    setIgnoredSessions(prev => prev.includes(selectedSessionId) ? prev : [...prev, selectedSessionId]);
    setActionNotice('Student ignored locally. Status updated instantly.');
  };

  const handleSendWarning = async () => {
    if (!selectedSession) return;
    setActionLoading(true);
    try {
      const warning = await warningAPI.create({
        studentId: selectedSession.studentId,
        examId: activeExamId,
        warningType: 'visual',
        message: 'Teacher issued warning',
        severity: 'medium',
        reason: 'Manual teacher warning',
        actionTaken: 'teacher_warning',
      });
      setWarnings(prev => [warning.data || warning, ...prev].slice(0, 50));
      setSessions(prev => prev.map(session => session._id === selectedSessionId ? { ...session, warningCount: (session.warningCount || 0) + 1 } : session));
      setActionNotice('Warning sent successfully.');
    } catch (err) {
      console.error('Send warning failed', err);
      setActionNotice('Failed to send warning.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleFlagSession = async () => {
    if (!selectedSessionId) return;
    setActionLoading(true);
    try {
      const response = await examSessionAPI.flag(selectedSessionId, { reviewNotes: 'Flagged by teacher on dashboard' });
      const updatedSession = response.data || response;
      setSessions(prev => prev.map(session => session._id === selectedSessionId ? updatedSession : session));
      setActionNotice('Student session flagged for review.');
    } catch (err) {
      console.error('Flag student failed', err);
      setActionNotice('Failed to flag student.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdateSessionStatus = async (statusPayload, successMessage) => {
    if (!selectedSessionId) return;
    setActionLoading(true);
    try {
      const response = await examSessionAPI.updateStatus(selectedSessionId, statusPayload);
      const updatedSession = response.data || response;
      setSessions(prev => prev.map(session => session._id === selectedSessionId ? updatedSession : session));
      setActionNotice(successMessage);
    } catch (err) {
      console.error('Session action failed', err);
      setActionNotice('Action failed.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleEliminateSession = () => {
    handleUpdateSessionStatus({
      sessionStatus: 'submitted',
      autoSubmitted: true,
      submissionReason: 'manual_elimination',
      endTime: new Date().toISOString(),
    }, 'Student eliminated and session submitted.');
  };

  const handleTerminateSession = () => {
    handleUpdateSessionStatus({
      sessionStatus: 'completed',
      submissionReason: 'manual_termination',
      endTime: new Date().toISOString(),
    }, 'Exam session terminated.');
  };

  // ✅ DEFENSIVE: Ensure all counts are safe even if data is missing/invalid
  const studentCount = Array.isArray(sessions) ? sessions.length : 0;
  const warningCount = Array.isArray(warnings) ? warnings.length : 0;
  const suspiciousCount = Array.isArray(violations) 
    ? violations.filter(v => v && v.severity === 'high').length 
    : 0;

  return (
    <div className="space-y-6">
      {/* Header Stats */}
      <div className="grid grid-cols-4 gap-4">
        {[
          { label: 'Active Students', value: studentCount, icon: '👥', color: 'cyan' },
          { label: 'Warnings', value: warningCount, icon: '⚠️', color: 'amber' },
          { label: 'Suspicious', value: suspiciousCount, icon: '🚨', color: 'red' },
          { label: 'Evidence Files', value: evidence.length, icon: '📁', color: 'purple' },
        ].map((stat, idx) => (
          <div key={idx} className="glass-card p-4 text-center">
            <div className="text-3xl mb-2">{stat.icon}</div>
            <div className="text-2xl font-bold text-white">{stat.value}</div>
            <div className="text-xs text-slate-400 mt-1">{stat.label}</div>
          </div>
        ))}
      </div>

      {pageLoading && (
        <div className="glass-card p-3 text-xs text-slate-300 border border-white/10 bg-slate-950/50">
          Monitoring dashboard loading exam data...
        </div>
      )}

      {/* Main Content Grid */}
      <div className="grid grid-cols-3 gap-6">
        {/* Left Column - Live Monitoring */}
        <div className="col-span-1">
          <LiveMonitoring 
            exams={exams}
            activeExamId={activeExamId}
            setActiveExamId={setActiveExamId}
            sessions={sessions}
            violations={violations}
            selectedSessionId={selectedSessionId}
            onSelectSession={handleSelectStudent}
          />
        </div>

        {/* Middle Column - Camera and Alerts */}
        <div className="col-span-1 space-y-6">
          <StudentCameraViewer 
            selectedSession={selectedSession}
            studentId={selectedStudentId}
          />
          <AlertPanel
            violations={violations}
            warnings={warnings}
          />
        </div>

        {/* Right Column - Teacher Actions, Evidence and History */}
        <div className="col-span-1 space-y-6">
          <StudentActionPanel
            selectedSession={selectedSession}
            ignored={ignoredSessions.includes(selectedSessionId)}
            onIgnore={handleIgnoreSession}
            onSendWarning={handleSendWarning}
            onFlag={handleFlagSession}
            onEliminate={handleEliminateSession}
            onTerminate={handleTerminateSession}
            loading={actionLoading}
            notice={actionNotice}
          />
          <EvidenceViewer 
            evidence={evidence}
            selectedViolationId={selectedSessionId}
          />
          <EventHistory 
            events={events}
            studentId={selectedStudentId}
          />
        </div>
      </div>

      {/* Settings */}
      <div className="glass-card p-4">
        <div className="flex items-center justify-between">
          <label className="text-sm text-slate-400">Refresh Interval</label>
          <select
            value={refreshInterval}
            onChange={(e) => setRefreshInterval(parseInt(e.target.value))}
            className="bg-surface-800 border border-white/10 rounded px-2 py-1 text-white text-xs focus:outline-none focus:border-cyan-500"
          >
            <option value={1000}>1s</option>
            <option value={3000}>3s</option>
            <option value={5000}>5s</option>
            <option value={10000}>10s</option>
          </select>
        </div>
      </div>
    </div>
  );
}
