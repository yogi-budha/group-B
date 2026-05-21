import React, { useState, useEffect, useRef, useCallback } from 'react';
import { examAPI, eventAPI, evidenceAPI, warningAPI, examSessionAPI, violationAPI } from '../services/api';
import io from 'socket.io-client';

const SOCKET_SERVER_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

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

const determineModerationStatus = (violation) => {
  const severity = violation.severity || 'medium';
  if (severity === 'high') return 'Suspicious';
  if (severity === 'medium') return 'Warning';
  return 'Normal';
};

// Live Monitoring Panel
const LiveMonitoring = ({ exams, activeExamId, setActiveExamId, sessions, violations }) => {
  const activeExam = exams.find(e => e._id === activeExamId);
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
                const relatedViolations = violations.filter(v => v.examId === activeExamId && v.studentId === session.studentId);
                const status = relatedViolations.length === 0 ? 'Normal' : 
                              relatedViolations.some(v => v.severity === 'high') ? 'Suspicious' :
                              relatedViolations.some(v => v.severity === 'medium') ? 'Warning' : 'Normal';
                const color = getStatusColor(status);

                return (
                  <div key={session._id} className={`flex items-center justify-between p-3 rounded-lg border ${getStatusBgClass(status)}`}>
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
                  </div>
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
  const recentAlerts = [...violations, ...warnings]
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
            const isWarning = alert.warningType !== undefined;
            const time = new Date(isViolation ? alert.timestamp : alert.issuedAt);
            const severity = isViolation ? alert.severity : alert.severity;
            const statusColor = getStatusColor(
              severity === 'high' ? 'Suspicious' : severity === 'medium' ? 'Warning' : 'Normal'
            );

            return (
              <div key={idx} className={`p-3 rounded-lg border text-xs ${getStatusBgClass(
                severity === 'high' ? 'Suspicious' : severity === 'medium' ? 'Warning' : 'Normal'
              )}`}>
                <div className="flex items-start justify-between mb-1">
                  <span className="font-medium">
                    {isViolation ? alert.type : alert.warningType}
                  </span>
                  <span className="text-slate-500">{time.toLocaleTimeString()}</span>
                </div>
                <p className="text-slate-300 line-clamp-2">{alert.details || alert.message}</p>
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
  const selectedEvidence = evidence.filter(e => !selectedViolationId || e.violationId === selectedViolationId);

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
  const displayEvents = studentId 
    ? events.filter(e => e.studentId === studentId)
    : events;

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
                <span className="text-xs font-medium text-slate-300">{event.eventType}</span>
                <span className="text-xs text-slate-500">{new Date(event.timestamp).toLocaleTimeString()}</span>
              </div>
              {event.details && (
                <p className="text-xs text-slate-400 mt-1 line-clamp-1">{event.details}</p>
              )}
            </div>
          ))}
        </div>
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
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshInterval, setRefreshInterval] = useState(3000);
  const socketRef = useRef(null);

  // Initialize Socket.IO
  useEffect(() => {
    socketRef.current = io(SOCKET_SERVER_URL, {
      reconnectionDelay: 1000,
      reconnection: true,
      reconnectionAttempts: 5,
      transports: ['websocket'],
    });

    socketRef.current.on('connect', () => {
      console.log('Teacher dashboard connected to real-time updates');
      socketRef.current.emit('join-admin-monitor');
    });

    socketRef.current.on('new-violation', (data) => {
      setViolations(prev => [data, ...prev].slice(0, 50));
    });

    socketRef.current.on('new-warning', (data) => {
      setWarnings(prev => [data, ...prev].slice(0, 50));
    });

    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
    };
  }, []);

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

  // Socket.IO Real-Time Updates
  useEffect(() => {
    if (!activeExamId) return;

    const token = localStorage.getItem('token');
    const socket = io(SOCKET_SERVER_URL, {
      auth: { token },
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: 5
    });

    // Join exam monitoring room
    socket.emit('join-exam', {
      examId: activeExamId,
      userId: localStorage.getItem('userId'),
    });

    console.log(`[TeacherLiveMonitoring] Joining exam-${activeExamId}`);

    // Listen for new violations
    socket.on('new-violation', (violationData) => {
      console.log('📋 New violation received:', violationData);
      setViolations(prev => {
        const exists = prev.find(v => v._id === violationData._id);
        if (exists) return prev;
        return [violationData, ...prev];
      });
    });

    // Listen for new warnings
    socket.on('new-warning', (warningData) => {
      console.log('⚠️ New warning received:', warningData);
      setWarnings(prev => {
        const exists = prev.find(w => w._id === warningData._id);
        if (exists) return prev;
        return [warningData, ...prev];
      });
    });

    // Connection handlers
    socket.on('connect', () => {
      console.log('✅ Socket.IO connected:', socket.id);
    });

    socket.on('disconnect', (reason) => {
      console.log('❌ Socket.IO disconnected:', reason);
    });

    socket.on('connect_error', (error) => {
      console.error('⚠️ Socket.IO connection error:', error);
    });

    return () => {
      socket.disconnect();
      console.log('[TeacherLiveMonitoring] Socket disconnected');
    };
  }, [activeExamId]);

  // Fetch data for active exam
  useEffect(() => {
    if (!activeExamId) return;

    const loadData = async () => {
      try {
        setLoading(true);
        const [sessionsRes, violationsRes, warningsRes, eventsRes, evidenceRes] = await Promise.all([
          examSessionAPI.getByExam(activeExamId),
          violationAPI.getForExam(activeExamId),
          warningAPI.getByExam(activeExamId),
          eventAPI.getByExam(activeExamId),
          evidenceAPI.getByExam(activeExamId),
        ]);

        setSessions(sessionsRes.sessions || []);
        setViolations(violationsRes || []);
        setWarnings(warningsRes.warnings || []);
        setEvents(eventsRes.events || []);
        setEvidence(evidenceRes.evidence || []);
      } catch (err) {
        console.error('Failed to load exam data:', err);
      } finally {
        setLoading(false);
      }
    };

    loadData();
    const interval = setInterval(loadData, refreshInterval);
    return () => clearInterval(interval);
  }, [activeExamId, refreshInterval]);

  const studentCount = sessions.length;
  const violationCount = violations.length;
  const warningCount = warnings.length;
  const suspiciousCount = violations.filter(v => v.severity === 'high').length;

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
          />
        </div>

        {/* Middle Column - Alerts and Events */}
        <div className="col-span-1 space-y-6">
          <AlertPanel
            violations={violations}
            warnings={warnings}
          />
        </div>

        {/* Right Column - Evidence and History */}
        <div className="col-span-1 space-y-6">
          <EvidenceViewer 
            evidence={evidence}
            selectedViolationId={selectedStudentId}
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
