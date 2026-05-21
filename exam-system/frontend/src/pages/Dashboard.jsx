import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { examAPI, resultAPI, violationAPI, userAPI, questionAPI } from '../services/api';
import TeacherLiveMonitoring from '../components/TeacherLiveMonitoring';
import TeacherStudentList from '../components/TeacherStudentList';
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
    { id: 'overview', label: 'Overview', icon: '◈' },
    { id: 'live-monitoring', label: 'Live Monitoring', icon: '📡' },
    { id: 'student-list', label: 'Student List', icon: '👥' },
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

const BarChartCard = ({ data, title, unit }) => {
  const max = Math.max(...data.map(d => d.count), 1);
  return (
    <div className="glass-card p-6">
      <h3 className="text-lg font-semibold text-white mb-4">{title}</h3>
      {data.length === 0 ? (
        <p className="text-slate-500 text-sm">No data available.</p>
      ) : (
        <div className="space-y-3">
          {data.map(d => (
            <div key={d.name} className="flex items-center gap-3">
              <div className="w-28 text-xs text-slate-400 truncate">{d.name}</div>
              <div className="flex-1 h-3 bg-surface-700 rounded overflow-hidden">
                <div className="h-full bg-cyan-500" style={{ width: `${(d.count / max) * 100}%` }} />
              </div>
              <div className="w-12 text-right text-xs text-white">{d.count}{unit}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const LineChartCard = ({ data, title }) => {
  const points = data.map((d, idx) => ({
    x: (idx / Math.max(data.length - 1, 1)) * 100,
    y: 100 - (d.count / Math.max(...data.map(p => p.count), 1)) * 100,
    label: new Date(d.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }));
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  return (
    <div className="glass-card p-6">
      <h3 className="text-lg font-semibold text-white mb-4">{title}</h3>
      {data.length === 0 ? (
        <p className="text-slate-500 text-sm">No progress data yet.</p>
      ) : (
        <div className="relative">
          <svg viewBox="0 0 100 100" className="w-full h-40">
            <path d={path} fill="none" stroke="#22d3ee" strokeWidth="2" />
            {points.map((p, idx) => (
              <circle key={idx} cx={p.x} cy={p.y} r="2" fill="#22d3ee" />
            ))}
          </svg>
          <div className="flex justify-between text-xs text-slate-400 mt-2">
            {points.map((p, idx) => (
              <span key={idx} className="w-12 text-left truncate">{p.label}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const TeacherDashboardPanel = ({ exams, selectedExamId, dashboard, loading, error, onSelectExam }) => {
  const selectedExam = exams.find(e => e._id === selectedExamId);
  if (!selectedExam) return (
    <div className="glass-card p-8 text-center text-slate-400">No exams available to show analytics.</div>
  );
  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white">Teacher Dashboard</h2>
          <p className="text-slate-400 mt-1">Analytics for your exam</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-slate-400 text-sm">Select Exam:</span>
          <select
            value={selectedExamId}
            onChange={e => onSelectExam(e.target.value)}
            className="bg-surface-800 border border-white/10 rounded-lg text-sm px-3 py-2 text-white"
          >
            {exams.map(o => (
              <option key={o._id} value={o._id}>{o.title}</option>
            ))}
          </select>
        </div>
      </div>

      {loading && (
        <div className="glass-card p-8 text-center text-slate-400">Loading analytics...</div>
      )}

      {error && (
        <div className="glass-card p-6 bg-red-500/10 border border-red-500/20 text-red-300">{error}</div>
      )}

      {dashboard && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Total Students', value: dashboard.totalStudents, color: '#06b6d4' },
              { label: 'Completed', value: dashboard.studentsCompleted, color: '#10b981' },
              { label: 'Flagged', value: dashboard.studentsFlagged, color: '#f97316' },
              { label: 'Active (last 30m)', value: dashboard.activeStudents, color: '#8b5cf6' },
            ].map(card => (
              <div key={card.label} className="glass-card p-5">
                <div className="text-4xl font-bold" style={{ color: card.color }}>{card.value}</div>
                <div className="text-xs text-slate-400 mt-1">{card.label}</div>
              </div>
            ))}
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <BarChartCard data={dashboard.warningsByStudent} title="Warnings by Student" unit="" />
            <LineChartCard data={dashboard.progressTimeline} title="Exam Progress Over Time" />
          </div>

          <div className="glass-card p-6">
            <h3 className="text-lg font-semibold text-white mb-4">Recent Violations</h3>
            {dashboard.recentViolations.length === 0 ? (
              <p className="text-slate-500 text-sm">No violations recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400 text-xs uppercase tracking-wider">
                      <th className="text-left px-6 py-3">Student</th>
                      <th className="text-left px-6 py-3">Violation</th>
                      <th className="text-left px-6 py-3">Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dashboard.recentViolations.map((v, i) => (
                      <tr key={i} className="border-b border-white/5 hover:bg-surface-700/20">
                        <td className="px-6 py-3 text-white">{v.student}</td>
                        <td className="px-6 py-3 text-slate-200 lowercase">{v.type.replace(/_/g, ' ')}</td>
                        <td className="px-6 py-3 text-slate-400 text-xs">{new Date(v.timestamp).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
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
          dashboard={teacherDashboard}
          loading={teacherLoading}
          error={teacherError}
          onSelectExam={setSelectedExamId}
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
      case 'live-monitoring': return user.role === 'teacher' ? <TeacherLiveMonitoring /> : null;
      case 'student-list': return user.role === 'teacher' ? (
        <TeacherStudentList 
          sessions={data.sessions || []}
          violations={data.violations || []}
          onSelectStudent={() => {}}
          selectedStudentId={null}
        />
      ) : null;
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
    <div className="flex min-h-screen bg-surface-900">
      <Sidebar role={user.role} active={active} setActive={setActive} onLogout={handleLogout} />
      <main className="flex-1 overflow-auto">
        <div className="p-8 max-w-6xl mx-auto animate-fade-in">
          {renderContent()}
        </div>
      </main>
    </div>
  );
}
