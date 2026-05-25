import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useSocket } from '../hooks/useSocket';
import { socketService } from '../services/socketService';
import { examAPI, resultAPI, violationAPI, userAPI, questionAPI } from '../services/api';
import TeacherWebRTCStreamViewer from '../components/TeacherWebRTCStreamViewer';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer,
  BarChart, Bar, PieChart, Pie, Cell, Legend
} from 'recharts';

// Sidebar
const Sidebar = ({ role, active, setActive, onLogout }) => {
  const studentNav = [
    { id: 'overview', label: 'Overview', icon: '◈' },
    { id: 'exams', label: 'My Exams', icon: '📋' },
    { id: 'results', label: 'My Results', icon: '📊' },
  ];
  const teacherNav = [
    { id: 'overview', label: 'Teacher Dashboard', icon: '◈' },
    { id: 'create-exam', label: 'Create Exam', icon: '✚' },
    { id: 'manage-exams', label: 'Manage Exams', icon: '📋' },
    { id: 'results', label: 'Student Results', icon: '📊' },
  ];
  const adminNav = [
    { id: 'overview', label: 'Overview', icon: '◈' },
    { id: 'users', label: 'Manage Users', icon: '👥' },
    { id: 'violations', label: 'Violations', icon: '⚠️' },
    { id: 'all-results', label: 'All Results', icon: '📊' },
  ];
  const nav = role === 'student' ? studentNav : role === 'teacher' ? teacherNav : adminNav;

  return (
    <aside className="w-60 shrink-0 bg-surface-800 border-r border-white/5 flex flex-col h-screen sticky top-0">
      <div className="p-6 border-b border-white/5">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white font-bold text-xs">EX</div>
          <span className="font-bold text-white text-sm">ExamShield<span className="text-cyan-400">AI</span></span>
        </div>
      </div>
      <nav className="flex-1 p-4 space-y-1">
        {nav.map(item => (
          <button
            key={item.id}
            onClick={() => setActive(item.id)}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all text-left ${
              active === item.id
                ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/20'
                : 'text-slate-400 hover:text-white hover:bg-surface-700'
            }`}
          >
            <span className="text-base">{item.icon}</span>
            {item.label}
          </button>
        ))}
      </nav>
      <div className="p-4 border-t border-white/5">
        <div className="mb-3 px-4 py-3 bg-surface-700 rounded-lg">
          <p className="text-xs text-slate-400 capitalize">{role}</p>
        </div>
        <button onClick={onLogout} className="w-full text-left px-4 py-2 text-sm text-slate-400 hover:text-red-400 transition-colors rounded-lg hover:bg-red-500/10">
          ⏻ Sign Out
        </button>
      </div>
    </aside>
  );
};

// ── Student Dashboard ──
const StudentExams = ({ exams }) => {
  const navigate = useNavigate();
  const now = new Date();
  return (
    <div>
      <h2 className="text-xl font-bold text-white mb-6">Available Exams</h2>
      {exams.length === 0 ? (
        <div className="glass-card p-12 text-center text-slate-500">No exams available yet.</div>
      ) : (
        <div className="grid gap-4">
          {exams.map(exam => {
            const start = new Date(exam.startTime);
            const end = new Date(exam.endTime);
            const isLive = now >= start && now <= end;
            const isPast = now > end;
            return (
              <div key={exam._id} className="glass-card p-6 flex items-center justify-between">
                <div>
                  <h3 className="text-white font-semibold text-lg">{exam.title}</h3>
                  <p className="text-slate-400 text-sm mt-1">{exam.description}</p>
                  <div className="flex items-center gap-4 mt-3 text-xs text-slate-500">
                    <span>⏱ {exam.duration} min</span>
                    <span>📝 {exam.totalMarks} marks</span>
                    <span>📅 {start.toLocaleDateString()}</span>
                  </div>
                </div>
                <div className="flex items-center gap-3 ml-4">
                  {isLive && (
                    <button
                      onClick={() => navigate(`/exam/${exam._id}/train`)}
                      className="btn-primary px-5 py-2 text-sm rounded-lg whitespace-nowrap"
                    >
                      Start Exam →
                    </button>
                  )}
                  {isPast && <span className="text-slate-500 text-sm px-4 py-2 glass-card">Ended</span>}
                  {!isLive && !isPast && (
                    <span className="text-amber-400 text-sm px-4 py-2 bg-amber-500/10 rounded-lg border border-amber-500/20">Upcoming</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const StudentResults = ({ results }) => {
  const { user } = useAuth();
  return (
    <div>
      <h2 className="text-xl font-bold text-white mb-6">My Results</h2>
      {results.length === 0 ? (
        <div className="glass-card p-12 text-center text-slate-500">No results yet. Take an exam first!</div>
      ) : (
        <div className="grid gap-4">
          {results.map(r => {
            const isStudent = user.role === 'student';
            const title = isStudent ? user.name : (r.studentId?.name || r.examId?.title || 'Exam');
            const submittedAt = new Date(r.submittedAt).toLocaleString();
            const subtitle = isStudent
              ? `Submitted ${submittedAt} · ${r.examId?.title || 'Exam'}`
              : (r.examId?.title ? `Exam: ${r.examId.title}` : `Submitted ${submittedAt}`);
            return (
              <div key={r._id} className="glass-card p-6 flex items-center justify-between">
                <div>
                  <h3 className="text-white font-semibold">{title}</h3>
                  <p className="text-slate-400 text-sm mt-1">
                    {subtitle}
                    {r.autoSubmitted && <span className="ml-2 text-amber-400 text-xs">(auto-submitted)</span>}
                  </p>
                </div>
                <div className="text-right">
                  <div className={`text-2xl font-bold ${r.passed ? 'text-emerald-400' : 'text-red-400'}`}>{r.percentage}%</div>
                  <div className="text-xs text-slate-500">{r.score}/{r.totalMarks} marks</div>
                  <div className={`text-xs mt-1 font-semibold ${r.passed ? 'text-emerald-400' : 'text-red-400'}`}>{r.passed ? 'PASSED' : 'FAILED'}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const StudentAnalytics = ({ exams, results }) => {
  const totalExamsTaken = results.length;
  const avgScore = totalExamsTaken
    ? Math.round(results.reduce((acc, r) => acc + (r.percentage || 0), 0) / totalExamsTaken)
    : 0;
  const passedCount = results.filter(r => r.passed).length;
  const failedCount = totalExamsTaken - passedCount;
  const pendingCount = Math.max(0, exams.length - totalExamsTaken);

  const scoreProgress = results
    .slice()
    .sort((a, b) => new Date(a.submittedAt) - new Date(b.submittedAt))
    .map((r, index) => ({
      name: `Exam ${index + 1}`,
      score: r.percentage || 0
    }));

  const subjectMap = results.reduce((map, r) => {
    const title = r.examId?.title || 'Unknown';
    const subject = title.split(/[-:|—]/)[0].trim() || title;
    if (!map[subject]) map[subject] = { score: 0, count: 0 };
    map[subject].score += r.percentage || 0;
    map[subject].count += 1;
    return map;
  }, {});

  const subjectData = Object.entries(subjectMap).map(([subject, data]) => ({
    subject,
    score: Math.round(data.score / Math.max(data.count, 1))
  }));

  const pieData = [
    { name: 'Passed', value: passedCount, color: '#22c55e' },
    { name: 'Failed', value: failedCount, color: '#ef4444' },
    { name: 'Pending', value: pendingCount, color: '#f59e0b' },
  ];

  return (
    <div>
      <h2 className="mt-10 text-xl font-bold text-white mb-6">Performance Analytics</h2>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Exams Taken', value: totalExamsTaken, color: '#06b6d4' },
          { label: 'Average Score', value: `${avgScore}%`, color: '#8b5cf6' },
          { label: 'Passed', value: passedCount, color: '#10b981' },
          { label: 'Failed', value: failedCount, color: '#ef4444' },
        ].map(card => (
          <div key={card.label} className="glass-card p-6">
            <div className="text-3xl font-black mb-1" style={{ color: card.color }}>{card.value}</div>
            <div className="text-slate-400 text-sm">{card.label}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="glass-card p-6 md:col-span-2">
          <h3 className="text-lg font-semibold text-white mb-4">Score Progress</h3>
          {scoreProgress.length === 0 ? (
            <p className="text-slate-500 text-sm">No scores yet. Take an exam to see progress.</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={scoreProgress} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} />
                <Tooltip formatter={value => `${value}%`} />
                <Line type="monotone" dataKey="score" stroke="#22d3ee" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="glass-card p-6">
          <h3 className="text-lg font-semibold text-white mb-4">Result Distribution</h3>
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={70} innerRadius={38}>
                {pieData.map((entry, index) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <Legend verticalAlign="bottom" height={36} iconType="circle" />
              <Tooltip formatter={value => value} />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="glass-card p-6">
          <h3 className="text-lg font-semibold text-white mb-4">Subject Performance</h3>
          {subjectData.length === 0 ? (
            <p className="text-slate-500 text-sm">No subjects available yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={subjectData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="subject" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} />
                <Tooltip formatter={value => `${value}%`} />
                <Bar dataKey="score" fill="#38bdf8" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
};

// ── Teacher Dashboard ──
const CreateExam = ({ onCreated }) => {
  const [form, setForm] = useState({ title: '', description: '', duration: 60, startTime: '', endTime: '', passingMarks: 50 });
  const [questions, setQuestions] = useState([{ question: '', options: ['', '', '', ''], correctAnswer: -1, marks: 1 }]);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const handleChange = e => setForm({ ...form, [e.target.name]: e.target.value });

  const updateQ = (i, key, val) => {
    const qs = [...questions];
    qs[i] = { ...qs[i], [key]: val };
    setQuestions(qs);
  };
  const updateOpt = (qi, oi, val) => {
    const qs = [...questions];
    qs[qi].options[oi] = val;
    setQuestions(qs);
  };
  const addQuestion = () => setQuestions([...questions, { question: '', options: ['', '', '', ''], correctAnswer: -1, marks: 1 }]);
  const removeQ = i => setQuestions(questions.filter((_, idx) => idx !== i));

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Validation: ensure each question that has text also has a selected correct option
    const invalidQuestion = questions.find(q => q.question.trim() && (q.correctAnswer == null || q.correctAnswer < 0));
    if (invalidQuestion) {
      setError('Please select a correct answer for every question before creating the exam.');
      return;
    }

    setLoading(true); setError(''); setSuccess('');
    try {
      const exam = await examAPI.create(form);
      if (questions.some(q => q.question.trim())) {
        const validQs = questions.filter(q => q.question.trim()).map((q, i) => ({ ...q, examId: exam.data._id, order: i }));
        await questionAPI.addBulk({ examId: exam.data._id, questions: validQs });
      }
      setSuccess('Exam created successfully!');
      setForm({ title: '', description: '', duration: 60, startTime: '', endTime: '', passingMarks: 50 });
      setQuestions([{ question: '', options: ['', '', '', ''], correctAnswer: -1, marks: 1 }]);
      onCreated?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create exam');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl">
      <h2 className="text-xl font-bold text-white mb-6">Create New Exam</h2>
      {success && <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm px-4 py-3 rounded-lg mb-4">{success}</div>}
      {error && <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm px-4 py-3 rounded-lg mb-4">{error}</div>}
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="glass-card p-6 space-y-4">
          <h3 className="text-slate-300 font-semibold text-sm uppercase tracking-wider">Exam Details</h3>
          {[
            { name: 'title', label: 'Title', type: 'text', placeholder: 'e.g. Introduction to Computer Science' },
            { name: 'description', label: 'Description', type: 'text', placeholder: 'Brief description' },
          ].map(f => (
            <div key={f.name}>
              <label className="block text-sm font-medium text-slate-400 mb-2">{f.label}</label>
              <input type={f.type} name={f.name} value={form[f.name]} onChange={handleChange}
                placeholder={f.placeholder} required={f.name === 'title'}
                className="w-full bg-surface-700 border border-surface-400 focus:border-cyan-500 text-white placeholder-slate-500 rounded-lg px-4 py-2.5 text-sm outline-none transition-colors" />
            </div>
          ))}
          <div className="grid grid-cols-3 gap-4">
            {[
              { name: 'duration', label: 'Duration (min)', type: 'number' },
              { name: 'passingMarks', label: 'Passing %', type: 'number' },
            ].map(f => (
              <div key={f.name}>
                <label className="block text-sm font-medium text-slate-400 mb-2">{f.label}</label>
                <input type={f.type} name={f.name} value={form[f.name]} onChange={handleChange}
                  className="w-full bg-surface-700 border border-surface-400 focus:border-cyan-500 text-white rounded-lg px-4 py-2.5 text-sm outline-none transition-colors" />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-4">
            {[{ name: 'startTime', label: 'Start Time' }, { name: 'endTime', label: 'End Time' }].map(f => (
              <div key={f.name}>
                <label className="block text-sm font-medium text-slate-400 mb-2">{f.label}</label>
                <input type="datetime-local" name={f.name} value={form[f.name]} onChange={handleChange} required
                  className="w-full bg-surface-700 border border-surface-400 focus:border-cyan-500 text-white rounded-lg px-4 py-2.5 text-sm outline-none transition-colors" />
              </div>
            ))}
          </div>
        </div>

        {/* Questions */}
        <div className="glass-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-slate-300 font-semibold text-sm uppercase tracking-wider">Questions ({questions.length})</h3>
            <button type="button" onClick={addQuestion} className="text-cyan-400 hover:text-cyan-300 text-sm font-medium">+ Add Question</button>
          </div>
          <div className="space-y-6">
            {questions.map((q, qi) => (
              <div key={qi} className="bg-surface-700/50 rounded-xl p-5 border border-white/5">
                <div className="flex justify-between items-start mb-3">
                  <span className="text-xs text-cyan-400 font-mono font-bold">Q{qi + 1}</span>
                  {questions.length > 1 && (
                    <button type="button" onClick={() => removeQ(qi)} className="text-red-400 text-xs hover:text-red-300">Remove</button>
                  )}
                </div>
                <input type="text" value={q.question} onChange={e => updateQ(qi, 'question', e.target.value)}
                  placeholder="Enter question..." required
                  className="w-full bg-surface-800 border border-surface-400 focus:border-cyan-500 text-white placeholder-slate-500 rounded-lg px-4 py-2.5 text-sm outline-none transition-colors mb-3" />
                <div className="grid grid-cols-2 gap-2 mb-3">
                  {q.options.map((opt, oi) => (
                    <div key={oi} className="flex items-center gap-2">
                      <input type="radio" name={`correct-${qi}`} checked={q.correctAnswer === oi}
                        onChange={() => updateQ(qi, 'correctAnswer', oi)}
                        className="accent-cyan-500" />
                      <input type="text" value={opt} onChange={e => updateOpt(qi, oi, e.target.value)}
                        placeholder={`Option ${oi + 1}`}
                        className="flex-1 bg-surface-800 border border-surface-400 focus:border-cyan-500 text-white placeholder-slate-500 rounded-lg px-3 py-2 text-sm outline-none transition-colors" />
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500">Marks:</span>
                  <input type="number" value={q.marks} onChange={e => updateQ(qi, 'marks', parseInt(e.target.value) || 1)}
                    min="1" max="100"
                    className="w-16 bg-surface-800 border border-surface-400 text-white rounded px-2 py-1 text-sm outline-none text-center" />
                  <span className="text-xs text-emerald-400 ml-2">
                    ✓ = {q.correctAnswer >= 0 ? `Option ${q.correctAnswer + 1}` : 'No correct option selected'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <button type="submit" disabled={loading} className="btn-primary py-3 px-8 rounded-lg text-base">
          {loading ? 'Creating...' : 'Create Exam'}
        </button>
      </form>
    </div>
  );
};

const ManageExams = ({ exams, onDelete }) => (
  <div>
    <h2 className="text-xl font-bold text-white mb-6">Manage Exams</h2>
    {exams.length === 0 ? (
      <div className="glass-card p-12 text-center text-slate-500">No exams created yet.</div>
    ) : (
      <div className="grid gap-4">
        {exams.map(exam => (
          <div key={exam._id} className="glass-card p-6 flex items-center justify-between">
            <div>
              <h3 className="text-white font-semibold">{exam.title}</h3>
              <p className="text-slate-400 text-sm mt-1">Duration: {exam.duration} min · {exam.totalMarks} total marks</p>
              <p className="text-slate-500 text-xs mt-1">
                {new Date(exam.startTime).toLocaleString()} → {new Date(exam.endTime).toLocaleString()}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button onClick={() => onDelete(exam._id)} className="text-red-400 hover:text-red-300 text-sm px-3 py-1.5 hover:bg-red-500/10 rounded-lg transition-colors">
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    )}
  </div>
);

// ── Admin Dashboard ──
const UsersPanel = ({ users, onToggle, onDelete }) => (
  <div>
    <h2 className="text-xl font-bold text-white mb-6">Manage Users ({users.length})</h2>
    <div className="glass-card overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-white/10 text-slate-400 text-xs uppercase tracking-wider">
            <th className="text-left px-6 py-4">Name</th>
            <th className="text-left px-6 py-4">Email</th>
            <th className="text-left px-6 py-4">Role</th>
            <th className="text-left px-6 py-4">Status</th>
            <th className="text-left px-6 py-4">Actions</th>
          </tr>
        </thead>
        <tbody>
          {users.map(u => (
            <tr key={u._id} className="border-b border-white/5 hover:bg-surface-700/30 transition-colors">
              <td className="px-6 py-4 text-white font-medium">{u.name}</td>
              <td className="px-6 py-4 text-slate-400">{u.email}</td>
              <td className="px-6 py-4">
                <span className={`px-2 py-1 rounded text-xs font-semibold capitalize ${
                  u.role === 'admin' ? 'bg-purple-500/20 text-purple-400' :
                  u.role === 'teacher' ? 'bg-blue-500/20 text-blue-400' : 'bg-emerald-500/20 text-emerald-400'
                }`}>{u.role}</span>
              </td>
              <td className="px-6 py-4">
                <span className={`text-xs font-semibold ${u.isActive ? 'text-emerald-400' : 'text-slate-500'}`}>
                  {u.isActive ? 'Active' : 'Inactive'}
                </span>
              </td>
              <td className="px-6 py-4">
                <div className="flex gap-2">
                  <button onClick={() => onToggle(u)} className="text-xs text-slate-400 hover:text-white px-2 py-1 rounded hover:bg-surface-600 transition-colors">
                    {u.isActive ? 'Disable' : 'Enable'}
                  </button>
                  <button onClick={() => onDelete(u._id)} className="text-xs text-red-400 hover:text-red-300 px-2 py-1 rounded hover:bg-red-500/10 transition-colors">
                    Delete
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

const TeacherDashboardPanel = ({
  exams,
  selectedExamId,
  onSelectExam,
  dashboard,
  loading,
  error,
  activeStudents,
  activeStudentsLoading,
  activeStudentsError,
  selectedStudentId,
  onSelectStudent,
  socketConnected,
}) => {
  const selectedExam = exams.find(e => e._id === selectedExamId) || null;
  const hasExams = exams.length > 0;
  const warningTotal = dashboard?.warningsByStudent?.reduce((sum, item) => sum + (item.count || 0), 0) || 0;
  const evidencePreview = (dashboard?.recentViolations || []).filter(v => v.snapshot).slice(0, 4);
  const recentEvents = dashboard?.recentViolations || [];

  const handleFullscreen = () => {
    const preview = document.getElementById('teacher-preview-card');
    if (preview?.requestFullscreen) {
      preview.requestFullscreen();
    }
  };

  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Active Students', value: dashboard?.activeStudents ?? 0, accent: 'text-sky-600', icon: '👥' },
          { label: 'Warnings', value: warningTotal, accent: 'text-amber-600', icon: '⚠️' },
          { label: 'Suspicious Activity', value: recentEvents.length, accent: 'text-rose-600', icon: '🚩' },
          { label: 'Evidence Files', value: evidencePreview.length, accent: 'text-slate-700', icon: '📁' },
        ].map(card => (
          <div key={card.label} className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.16em] text-slate-500">{card.label}</p>
                <p className={`mt-4 text-3xl font-semibold ${card.accent}`}>{card.value}</p>
              </div>
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-xl">
                {card.icon}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.8fr_1fr]">
        <div className="space-y-6">
          <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">Live Student Camera Feed</p>
                <h2 className="mt-3 text-2xl font-semibold text-slate-900">Monitoring {selectedExam ? selectedExam.title : 'Exam selection'}</h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">Live mobile camera feeds, warnings and evidence in one clean teacher view.</p>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
                  <label className="text-xs uppercase tracking-[0.18em] text-slate-500">Select exam</label>
                  <select
                    value={selectedExamId || ''}
                    onChange={e => onSelectExam(e.target.value)}
                    className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 shadow-sm outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-200"
                  >
                    <option value="" disabled>{exams.length ? 'Choose exam' : 'No exams available'}</option>
                    {exams.map(exam => (
                      <option key={exam._id} value={exam._id}>{exam.title}</option>
                    ))}
                  </select>
                </div>
              </div>
              <span className={`rounded-full px-3 py-2 text-sm font-medium ${socketConnected ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                {socketConnected ? 'Realtime connected' : 'Socket disconnected'}
              </span>
            </div>

            {!selectedExam ? (
              <div className="mt-6 rounded-3xl bg-slate-50 p-10 text-center text-slate-500">
                {hasExams ? 'Please choose an exam to view live monitoring and analytics.' : 'No exams available to show analytics.'}
              </div>
            ) : (
              <>
                <div id="teacher-preview-card" className="mt-6 overflow-hidden rounded-[28px] border border-slate-200 bg-slate-950">
                  <TeacherWebRTCStreamViewer examId={selectedExamId} socketService={socketService} className="h-[360px] w-full" />
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {activeStudentsLoading ? (
                    <div className="rounded-3xl bg-slate-50 p-6 text-center text-slate-500">Loading active students...</div>
                  ) : activeStudentsError ? (
                    <div className="rounded-3xl bg-rose-50 p-6 text-center text-rose-600">{activeStudentsError}</div>
                  ) : activeStudents.length === 0 ? (
                    <div className="rounded-3xl bg-slate-50 p-6 text-center text-slate-500">No active mobile cameras connected yet.</div>
                  ) : (
                    activeStudents.slice(0, 4).map(student => (
                      <div key={student.socketId} className={`rounded-3xl border p-4 transition ${selectedStudentId === student.studentId ? 'border-sky-500/30 bg-sky-50' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                        <div className="flex items-start justify-between gap-3 mb-3">
                          <div>
                            <p className="text-sm font-semibold text-slate-900 truncate">{student.studentId}</p>
                            <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-500">Exam in progress</p>
                          </div>
                          <div className="rounded-2xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600">Live</div>
                        </div>
                        <div className="mt-4 flex items-center justify-between gap-3 text-sm text-slate-500">
                          <span>{warningTotal} warnings</span>
                          <button
                            type="button"
                            onClick={() => {
                              onSelectStudent(student.studentId);
                              handleFullscreen();
                            }}
                            className="rounded-2xl bg-slate-950 px-3 py-2 text-white transition hover:bg-slate-800"
                          >
                            Fullscreen
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">Alerts & Warnings</p>
              <div className="mt-5 space-y-4">
                {(dashboard?.warningsByStudent || []).slice(0, 4).map(warning => (
                  <div key={warning.name} className="rounded-3xl bg-slate-50 p-4">
                    <p className="text-sm font-semibold text-slate-900 truncate">{warning.name}</p>
                    <p className="mt-1 text-xs text-slate-500">{warning.count} warning{warning.count === 1 ? '' : 's'}</p>
                  </div>
                ))}
                {dashboard?.warningsByStudent?.length === 0 && (
                  <p className="text-sm text-slate-500">No active warnings yet.</p>
                )}
              </div>
            </div>

            <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">Teacher Controls</p>
              <div className="mt-5 grid gap-3">
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="rounded-3xl border border-slate-200 bg-slate-100 px-4 py-3 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-200"
                >
                  Refresh live student status
                </button>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="rounded-3xl border border-slate-200 bg-slate-100 px-4 py-3 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-200"
                >
                  Sync realtime sessions
                </button>
                <button
                  type="button"
                  className="rounded-3xl border border-sky-500 bg-sky-500 px-4 py-3 text-left text-sm font-semibold text-white transition hover:bg-sky-600"
                >
                  View camera stream details
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">Evidence</p>
            <div className="mt-5 space-y-4">
              {evidencePreview.length > 0 ? evidencePreview.map((item, index) => (
                <div key={index} className="grid gap-3 sm:grid-cols-[auto_1fr] items-center rounded-3xl bg-slate-50 p-4">
                  <div className="h-14 w-14 overflow-hidden rounded-3xl bg-slate-200">
                    <img src={item.snapshot} alt="evidence" className="h-full w-full object-cover" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{item.student}</p>
                    <p className="mt-1 text-xs text-slate-500">{item.type.replace(/_/g, ' ')}</p>
                  </div>
                </div>
              )) : (
                <p className="text-sm text-slate-500">No evidence available yet.</p>
              )}
            </div>
          </div>

          <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-sm">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">Event History</p>
            <div className="mt-5 space-y-3">
              {recentEvents.slice(0, 5).map((event, index) => (
                <div key={index} className="rounded-3xl bg-slate-50 p-4">
                  <p className="text-sm font-semibold text-slate-900">{event.student}</p>
                  <p className="mt-1 text-xs text-slate-500">{event.type.replace(/_/g, ' ')}</p>
                  <p className="mt-2 text-xs text-slate-400">{new Date(event.timestamp).toLocaleString()}</p>
                </div>
              ))}
              {recentEvents.length === 0 && (
                <p className="text-sm text-slate-500">No recent events.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const ViolationsPanel = ({ violations }) => {
  const typeColors = {
    camera_blocked: 'text-red-400 bg-red-500/10',
    no_face: 'text-amber-400 bg-amber-500/10',
    multiple_face: 'text-red-400 bg-red-500/10',
    object_detected: 'text-red-400 bg-red-500/10',
    tab_switch: 'text-orange-400 bg-orange-500/10',
    fullscreen_exit: 'text-yellow-400 bg-yellow-500/10',
    movement_detected: 'text-blue-400 bg-blue-500/10'
  };
  return (
    <div>
      <h2 className="text-xl font-bold text-white mb-6">Violation Logs ({violations.length})</h2>
      <div className="glass-card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/10 text-slate-400 text-xs uppercase tracking-wider">
              <th className="text-left px-6 py-4">Student</th>
              <th className="text-left px-6 py-4">Exam</th>
              <th className="text-left px-6 py-4">Violation</th>
              <th className="text-left px-6 py-4">Severity</th>
              <th className="text-left px-6 py-4">Time</th>
            </tr>
          </thead>
          <tbody>
            {violations.map(v => (
              <tr key={v._id} className="border-b border-white/5 hover:bg-surface-700/30">
                <td className="px-6 py-4 text-white">{v.studentId?.name || 'Unknown'}</td>
                <td className="px-6 py-4 text-slate-400">{v.examId?.title || 'Unknown'}</td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-3">
                    <span className={`text-xs px-2 py-1 rounded font-mono font-semibold ${typeColors[v.type] || 'text-slate-400'}`}>
                      {v.type}
                    </span>
                    {v.snapshot && (
                      <img src={v.snapshot} alt="snapshot" className="w-12 h-8 object-cover rounded border border-white/10" />
                    )}
                  </div>
                </td>
                <td className="px-6 py-4">
                  <span className={`text-xs font-semibold ${v.severity === 'high' ? 'text-red-400' : v.severity === 'medium' ? 'text-amber-400' : 'text-slate-400'}`}>
                    {v.severity?.toUpperCase()}
                  </span>
                </td>
                <td className="px-6 py-4 text-slate-500 text-xs">{new Date(v.timestamp).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ── MAIN DASHBOARD ──
export default function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [active, setActive] = useState('overview');
  const [data, setData] = useState({ exams: [], results: [], violations: [], users: [], stats: {} });
  const [loading, setLoading] = useState(true);

  // Teacher dashboard state
  const [selectedExamId, setSelectedExamId] = useState(null);
  const [teacherDashboard, setTeacherDashboard] = useState(null);
  const [teacherLoading, setTeacherLoading] = useState(false);
  const [teacherError, setTeacherError] = useState('');
  const [activeStudents, setActiveStudents] = useState([]);
  const [activeStudentsLoading, setActiveStudentsLoading] = useState(false);
  const [activeStudentsError, setActiveStudentsError] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const { isConnected: socketConnected } = useSocket(localStorage.getItem('token'), user?._id);

  const loadData = useCallback(async () => {
    try {
      const [exams] = await Promise.all([examAPI.getAll()]);
      setData(d => ({ ...d, exams: exams.data }));
      if (user.role === 'student') {
        const results = await resultAPI.getMine();
        setData(d => ({ ...d, results: results.data }));
      }
      if (user.role === 'teacher') {
        // Teacher should see results from their exams in the "Student Results" tab.
        const resultsByExam = await Promise.all(
          exams.data.map(exam =>
            resultAPI.getForExam(exam._id)
              .then(res => res.data)
              .catch(() => [])
          )
        );
        setData(d => ({ ...d, results: resultsByExam.flat() }));
        setSelectedExamId(exams.data.length ? exams.data[0]._id : null);
      }
      if (user.role === 'admin') {
        const [users, violations, stats, results] = await Promise.all([
          userAPI.getAll(), violationAPI.getAll(), userAPI.getStats(), resultAPI.getAll()
        ]);
        setData(d => ({ ...d, users: users.data, violations: violations.data, stats: stats.data, results: results.data }));
      }
    } catch (e) {} finally { setLoading(false); }
  }, [user]);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    const loadTeacherDashboard = async () => {
      if (user.role !== 'teacher' || !selectedExamId) return;
      setTeacherLoading(true);
      setTeacherError('');
      try {
        const res = await examAPI.getDashboard(selectedExamId);
        setTeacherDashboard(res.data);
      } catch (err) {
        setTeacherError(err.response?.data?.message || 'Failed to load dashboard');
      } finally {
        setTeacherLoading(false);
      }
    };
    loadTeacherDashboard();
  }, [user.role, selectedExamId]);

  useEffect(() => {
    const loadActiveStudents = async () => {
      if (user.role !== 'teacher' || !selectedExamId) return;
      setActiveStudentsLoading(true);
      setActiveStudentsError('');
      try {
        const res = await examAPI.getActiveStudents(selectedExamId);
        const students = res.data?.students || [];
        setActiveStudents(students);
        setSelectedStudentId(prev => students.some(s => s.studentId === prev) ? prev : (students[0]?.studentId || null));
      } catch (err) {
        setActiveStudentsError(err.response?.data?.message || 'Failed to load active students');
        setActiveStudents([]);
        setSelectedStudentId(null);
      } finally {
        setActiveStudentsLoading(false);
      }
    };
    loadActiveStudents();
  }, [user.role, selectedExamId]);

  useEffect(() => {
    if (user.role !== 'teacher' || !socketConnected || !selectedExamId) return;
    socketService.joinExam(selectedExamId, user._id, 'teacher');
    return () => {
      socketService.leaveExam(selectedExamId, user._id, 'teacher');
    };
  }, [socketConnected, selectedExamId, user.role, user._id]);

  const handleLogout = () => { logout(); navigate('/'); };

  const handleDeleteExam = async (id) => {
    if (!window.confirm('Delete this exam?')) return;
    try { await examAPI.delete(id); loadData(); } catch (e) {}
  };

  const handleToggleUser = async (u) => {
    try { await userAPI.update(u._id, { isActive: !u.isActive }); loadData(); } catch (e) {}
  };

  const handleDeleteUser = async (id) => {
    if (!window.confirm('Delete this user?')) return;
    try { await userAPI.delete(id); loadData(); } catch (e) {}
  };

  const renderOverview = () => {
    if (user.role === 'teacher') {
      return (
        <TeacherDashboardPanel
          exams={data.exams}
          selectedExamId={selectedExamId}
          onSelectExam={setSelectedExamId}
          dashboard={teacherDashboard}
          loading={teacherLoading}
          error={teacherError}
          activeStudents={activeStudents}
          activeStudentsLoading={activeStudentsLoading}
          activeStudentsError={activeStudentsError}
          selectedStudentId={selectedStudentId}
          onSelectStudent={setSelectedStudentId}
          socketConnected={socketConnected}
        />
      );
    }

    const statCards = user.role === 'student' ? [
      { label: 'Available Exams', value: data.exams.length, color: '#06b6d4' },
      { label: 'Completed', value: data.results.length, color: '#10b981' },
      { label: 'Avg Score', value: data.results.length ? Math.round(data.results.reduce((a, r) => a + r.percentage, 0) / data.results.length) + '%' : '–', color: '#8b5cf6' },
      { label: 'Pass Rate', value: data.results.length ? Math.round(data.results.filter(r => r.passed).length / data.results.length * 100) + '%' : '–', color: '#f59e0b' },
    ] : [
      { label: 'Total Students', value: data.stats.students || 0, color: '#06b6d4' },
      { label: 'Total Teachers', value: data.stats.teachers || 0, color: '#8b5cf6' },
      { label: 'Total Exams', value: data.stats.exams || 0, color: '#10b981' },
      { label: 'Total Violations', value: data.stats.violations || 0, color: '#ef4444' },
    ];
    return (
      <div>
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-white">Welcome back, {user.name.split(' ')[0]} 👋</h2>
          <p className="text-slate-400 mt-1 capitalize">{user.role} dashboard · ExamShieldAI</p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {statCards.map(s => (
            <div key={s.label} className="glass-card p-6">
              <div className="text-3xl font-black mb-1" style={{ color: s.color }}>{s.value}</div>
              <div className="text-slate-400 text-sm">{s.label}</div>
            </div>
          ))}
        </div>
        {user.role === 'student' && (
          <>
            <StudentAnalytics exams={data.exams} results={data.results} />
            {data.exams.length > 0 && (
              <div className="mt-8">
                <h3 className="text-white font-semibold mb-4">Upcoming Exams</h3>
                <div className="grid gap-3">
                  {data.exams.slice(0, 3).map(exam => (
                    <div key={exam._id} className="glass-card p-4 flex items-center justify-between">
                      <div>
                        <p className="text-white font-medium">{exam.title}</p>
                        <p className="text-slate-400 text-xs mt-0.5">{new Date(exam.startTime).toLocaleDateString()} · {exam.duration} min</p>
                      </div>
                      <button onClick={() => navigate(`/exam/${exam._id}/train`)} className="text-cyan-400 hover:text-cyan-300 text-sm">
                        Start →
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  const renderContent = () => {
    if (loading) return <div className="flex items-center justify-center h-64"><div className="w-8 h-8 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" /></div>;
    switch (active) {
      case 'overview': return renderOverview();
      case 'exams': return <StudentExams exams={data.exams} />;
      case 'results': return <StudentResults results={data.results} />;
      case 'create-exam': return <CreateExam onCreated={loadData} />;
      case 'manage-exams': return <ManageExams exams={data.exams} onDelete={handleDeleteExam} />;
      case 'users': return <UsersPanel users={data.users} onToggle={handleToggleUser} onDelete={handleDeleteUser} />;
      case 'violations': return <ViolationsPanel violations={data.violations} />;
      case 'all-results': return <StudentResults results={[]} />;
      default: return renderOverview();
    }
  };

  return (
    <div className="flex min-h-screen bg-slate-100">
      <Sidebar role={user.role} active={active} setActive={setActive} onLogout={handleLogout} />
      <main className="flex-1 overflow-auto">
        <div className="p-8 max-w-6xl mx-auto animate-fade-in">
          {renderContent()}
        </div>
      </main>
    </div>
  );
}
