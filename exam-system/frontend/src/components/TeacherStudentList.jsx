import React, { useState } from 'react';

const getStatusIcon = (status) => {
  switch (status) {
    case 'Normal':
      return '✓';
    case 'Warning':
      return '⚠';
    case 'Suspicious':
      return '🚨';
    case 'Eliminated':
      return '✕';
    default:
      return '?';
  }
};

const getStatusBgClass = (status) => {
  switch (status) {
    case 'Normal':
      return 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400';
    case 'Warning':
      return 'bg-amber-500/10 border-amber-500/20 text-amber-400';
    case 'Suspicious':
      return 'bg-orange-500/10 border-orange-500/20 text-orange-400';
    case 'Eliminated':
      return 'bg-red-500/10 border-red-500/20 text-red-400';
    default:
      return 'bg-slate-500/10 border-slate-500/20 text-slate-400';
  }
};

const getStudentIdentifier = (sessionOrValue) => {
  if (!sessionOrValue) return '';
  if (typeof sessionOrValue === 'string') return sessionOrValue;
  if (sessionOrValue.studentId) {
    if (typeof sessionOrValue.studentId === 'string') return sessionOrValue.studentId;
    return sessionOrValue.studentId._id || sessionOrValue.studentId.name || '';
  }
  return sessionOrValue._id || '';
};

const determineStudentStatus = (session, violations, ignoredSessionIds = []) => {
  if (!session) return 'Normal';
  const sessionId = session._id;
  if (ignoredSessionIds.includes(sessionId)) return 'Normal';

  if (session.sessionStatus === 'flagged' || session.requiresReview) return 'Suspicious';
  if (session.sessionStatus === 'submitted' && session.submissionReason?.includes('elimination')) return 'Eliminated';

  const sessionViolations = violations.filter(v => getStudentIdentifier(v) === getStudentIdentifier(session) && v.examId === session.examId);
  if (sessionViolations.length === 0) return 'Normal';

  const highSeverity = sessionViolations.some(v => v.severity === 'high');
  if (highSeverity) return 'Suspicious';

  const mediumSeverity = sessionViolations.some(v => v.severity === 'medium');
  if (mediumSeverity) return 'Warning';

  return 'Normal';
};

export default function TeacherStudentList({ sessions, violations, onSelectStudent, selectedStudentId, examId, ignoredSessionIds = [] }) {
  const [filter, setFilter] = useState('all');
  const [searchText, setSearchText] = useState('');
  const [sortBy, setSortBy] = useState('name');

  const filteredSessions = sessions.filter(session => {
    if (examId && session.examId !== examId) return false;
    
    const status = determineStudentStatus(session, violations, ignoredSessionIds);
    if (filter !== 'all' && filter !== status.toLowerCase()) return false;
    
    const displayName = typeof session.studentId === 'string' ? session.studentId : session.studentId?.name || session.studentId?._id || '';
    if (searchText && !displayName.toLowerCase().includes(searchText.toLowerCase())) return false;
    
    return true;
  });

  const sortedSessions = [...filteredSessions].sort((a, b) => {
    if (sortBy === 'name') {
      const nameA = typeof a.studentId === 'string' ? a.studentId : a.studentId?.name || a.studentId?._id || '';
      const nameB = typeof b.studentId === 'string' ? b.studentId : b.studentId?.name || b.studentId?._id || '';
      return nameA.localeCompare(nameB);
    }
    if (sortBy === 'violations') {
      const violationsA = violations.filter(v => getStudentIdentifier(v) === getStudentIdentifier(a)).length;
      const violationsB = violations.filter(v => getStudentIdentifier(v) === getStudentIdentifier(b)).length;
      return violationsB - violationsA;
    }
    if (sortBy === 'duration') {
      const durationA = a.actualDuration || 0;
      const durationB = b.actualDuration || 0;
      return durationB - durationA;
    }
    return 0;
  });

  return (
    <div className="glass-card p-6">
      <h2 className="text-2xl font-bold text-white mb-6">Student List</h2>

      {/* Filters and Search */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div>
          <label className="text-xs text-slate-400 block mb-2">Search</label>
          <input
            type="text"
            placeholder="Student ID, name..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="w-full bg-surface-800 border border-white/10 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-cyan-500 placeholder-slate-600"
          />
        </div>

        <div>
          <label className="text-xs text-slate-400 block mb-2">Status</label>
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="w-full bg-surface-800 border border-white/10 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-cyan-500"
          >
            <option value="all">All Students</option>
            <option value="normal">Normal</option>
            <option value="warning">Warning</option>
            <option value="suspicious">Suspicious</option>
            <option value="eliminated">Eliminated</option>
          </select>
        </div>

        <div>
          <label className="text-xs text-slate-400 block mb-2">Sort By</label>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="w-full bg-surface-800 border border-white/10 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-cyan-500"
          >
            <option value="name">Name</option>
            <option value="violations">Violations</option>
            <option value="duration">Duration</option>
          </select>
        </div>
      </div>

      {/* Status Pills for Quick Filter */}
      <div className="flex gap-2 mb-6">
        {['all', 'normal', 'warning', 'suspicious', 'eliminated'].map(status => {
          const count = status === 'all'
            ? sessions.length
            : sessions.filter(s => determineStudentStatus(s, violations, ignoredSessionIds) === status.charAt(0).toUpperCase() + status.slice(1)).length;

          return (
            <button
              key={status}
              onClick={() => setFilter(status)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${
                filter === status
                  ? 'bg-cyan-500/20 border border-cyan-500/40 text-cyan-400'
                  : 'bg-surface-800 border border-white/10 text-slate-400 hover:border-white/20'
              }`}
            >
              {status.charAt(0).toUpperCase() + status.slice(1)} ({count})
            </button>
          );
        })}
      </div>

      {/* Student Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/10">
              <th className="text-left py-3 px-4 text-slate-400 font-semibold text-xs uppercase tracking-wider">Student</th>
              <th className="text-left py-3 px-4 text-slate-400 font-semibold text-xs uppercase tracking-wider">Status</th>
              <th className="text-center py-3 px-4 text-slate-400 font-semibold text-xs uppercase tracking-wider">Violations</th>
              <th className="text-center py-3 px-4 text-slate-400 font-semibold text-xs uppercase tracking-wider">Time</th>
              <th className="text-center py-3 px-4 text-slate-400 font-semibold text-xs uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody>
            {sortedSessions.length === 0 ? (
              <tr>
                <td colSpan="5" className="text-center py-8 text-slate-500 text-sm">
                  No students found
                </td>
              </tr>
            ) : (
              sortedSessions.map((session) => {
                const status = determineStudentStatus(session, violations, ignoredSessionIds);
                const sessionViolations = violations.filter(v => getStudentIdentifier(v) === getStudentIdentifier(session) && v.examId === session.examId);
                const duration = Math.round((new Date() - new Date(session.startTime)) / 1000 / 60);

                return (
                  <tr
                    key={session._id}
                    onClick={() => onSelectStudent(session._id)}
                    className={`border-b border-white/5 hover:bg-white/5 cursor-pointer transition-colors ${
                      selectedStudentId === session._id ? 'bg-cyan-500/10 border-b border-cyan-500/20' : ''
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div>
                        <p className="text-white font-medium">{getStudentIdentifier(session)}</p>
                        <p className="text-xs text-slate-500 mt-1">{new Date(session.startTime).toLocaleTimeString()}</p>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`inline-flex items-center gap-2 px-2 py-1 rounded-full border text-xs font-medium ${getStatusBgClass(status)}`}>
                        {getStatusIcon(status)} {status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className={`inline-block px-2 py-1 rounded text-xs font-semibold ${
                        sessionViolations.length === 0 ? 'bg-emerald-500/10 text-emerald-400' :
                        sessionViolations.some(v => v.severity === 'high') ? 'bg-red-500/10 text-red-400' :
                        'bg-amber-500/10 text-amber-400'
                      }`}>
                        {sessionViolations.length}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center text-slate-400">
                      {duration} min
                    </td>
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectStudent(session._id);
                        }}
                        className="text-cyan-400 hover:text-cyan-300 transition-colors text-xs font-medium"
                      >
                        View Details →
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Summary Stats */}
      <div className="mt-6 pt-6 border-t border-white/10 grid grid-cols-4 gap-4">
        {[
          { label: 'Total Students', value: sessions.length },
          { label: 'Normal', value: sessions.filter(s => determineStudentStatus(s, violations) === 'Normal').length },
          { label: 'Warnings', value: sessions.filter(s => determineStudentStatus(s, violations) === 'Warning').length },
          { label: 'Suspicious', value: sessions.filter(s => determineStudentStatus(s, violations) === 'Suspicious').length },
        ].map((stat, idx) => (
          <div key={idx} className="text-center">
            <div className="text-2xl font-bold text-white">{stat.value}</div>
            <div className="text-xs text-slate-500 mt-1">{stat.label}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
