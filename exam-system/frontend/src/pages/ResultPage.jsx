import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { resultAPI, examAPI } from '../services/api';

export default function ResultPage() {
  const { resultId } = useParams();
  const [result, setResult] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    // Try direct fetch first, then fallback to mine list
    const fetchResult = async () => {
      try {
        const res = await resultAPI.getById(resultId);
        setResult(res.data);
        return res.data;
      } catch (err) {
        // If access-denied, show error; otherwise attempt to locate within "my results"
        const message = err?.response?.data?.message;
        if (message) setError(message);
        try {
          const mineRes = await resultAPI.getMine();
          const found = mineRes.data.find(r => r._id === resultId);
          if (found) {
            setResult(found);
            setError('');
            return found;
          }
        } catch (innerErr) {
          if (!message) setError(innerErr?.response?.data?.message || 'Unable to load result');
        }
      } finally {
        setLoading(false);
      }
      return null;
    };

    const load = async () => {
      const res = await fetchResult();
      if (res?.examId) {
        try {
          const examId = res.examId._id || res.examId;
          const examRes = await examAPI.getWithQuestions(examId);
          setQuestions(examRes.data.questions || []);
        } catch {
          // ignore; extra data is optional
        }
      }
    };

    load();
  }, [resultId]);

  if (loading) return (
    <div className="min-h-screen bg-surface-900 flex items-center justify-center">
      <div className="w-10 h-10 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (!result) return (
    <div className="min-h-screen bg-surface-900 flex items-center justify-center">
      <div className="text-center">
        <p className="text-slate-400 mb-4">{error || 'Result not found'}</p>
        <Link to="/dashboard" className="btn-primary px-6 py-2 rounded-lg text-sm">Back to Dashboard</Link>
      </div>
    </div>
  );

  const scoreColor = result.passed ? '#10b981' : '#ef4444';
  const scoreLabel = result.passed ? 'PASSED' : 'FAILED';
  const answeredCount = result.answers?.filter(a => a.selectedOption >= 0).length || 0;
  const timeTakenMin = Math.floor(result.timeTaken / 60);
  const timeTakenSec = result.timeTaken % 60;

  return (
    <div className="min-h-screen bg-surface-900 grid-bg flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-2xl animate-slide-up">
        {/* Header */}
        <div className="text-center mb-8">
          <div className={`inline-flex items-center gap-2 px-6 py-3 rounded-full text-lg font-black mb-4 ${
            result.passed ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30' : 'bg-red-500/15 text-red-400 border border-red-500/30'
          }`}>
            {result.passed ? '🎉' : '❌'} {scoreLabel}
          </div>
          <h1 className="text-3xl font-bold text-white">Exam Results</h1>
          {result.examId?.title && <p className="text-slate-400 mt-2">{result.examId.title}</p>}
        </div>

        {/* Score ring card */}
        <div className="glass-card p-8 mb-6 text-center">
          <div className="relative inline-flex items-center justify-center w-40 h-40 mb-4">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 160 160">
              <circle cx="80" cy="80" r="70" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="12" />
              <circle cx="80" cy="80" r="70" fill="none"
                stroke={scoreColor}
                strokeWidth="12"
                strokeDasharray={`${2 * Math.PI * 70}`}
                strokeDashoffset={`${2 * Math.PI * 70 * (1 - result.percentage / 100)}`}
                strokeLinecap="round"
                style={{ transition: 'stroke-dashoffset 1s ease', filter: `drop-shadow(0 0 8px ${scoreColor})` }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-4xl font-black" style={{ color: scoreColor }}>{result.percentage}%</span>
              <span className="text-slate-400 text-xs">Score</span>
            </div>
          </div>
          <p className="text-slate-300 text-lg font-medium">{result.score} / {result.totalMarks} marks</p>
          {result.autoSubmitted && (
            <div className="mt-4 inline-flex items-center gap-2 bg-amber-500/10 border border-amber-500/20 text-amber-400 text-sm px-4 py-2 rounded-lg">
              ⚠ Auto-submitted due to violations
            </div>
          )}
        </div>

        {/* Stat grid */}
        <div className="grid grid-cols-2 gap-4 mb-6">
          {[
            { label: 'Time Taken', value: `${timeTakenMin}m ${timeTakenSec}s`, icon: '⏱' },
            { label: 'Submitted At', value: new Date(result.submittedAt).toLocaleTimeString(), icon: '📅' },
            { label: 'Questions Answered', value: `${answeredCount} / ${result.answers?.length || 0}`, icon: '📝' },
            { label: 'Status', value: result.passed ? 'Pass' : 'Fail', icon: result.passed ? '✅' : '❌' },
          ].map(item => (
            <div key={item.label} className="glass-card p-5 text-center">
              <div className="text-2xl mb-1">{item.icon}</div>
              <div className="text-white font-bold text-lg mb-1">{item.value}</div>
              <div className="text-slate-400 text-xs">{item.label}</div>
            </div>
          ))}
        </div>

        <div className="flex gap-4">
          <Link to="/dashboard" className="flex-1 text-center bg-surface-600 hover:bg-surface-500 border border-white/10 text-white font-medium py-3 rounded-lg transition-colors text-sm">
            ← Dashboard
          </Link>
          <Link to="/dashboard" className="flex-1 text-center btn-primary py-3 rounded-lg text-sm">
            View All Results
          </Link>
        </div>

        {questions.length > 0 && (
          <div className="glass-card p-6 mt-6">
            <h3 className="text-lg font-semibold text-white mb-4">Question Breakdown</h3>
            <div className="space-y-4">
              {questions.map((q, idx) => {
                const answer = result.answers?.find(a => a.questionId === q._id || a.questionId === q._id?.toString());
                const selected = answer?.selectedOption;
                return (
                  <div key={q._id} className="bg-surface-800/50 border border-white/10 rounded-lg p-4">
                    <div className="text-sm text-slate-200 font-semibold mb-3">{idx + 1}. {q.question}</div>
                    <div className="grid gap-2">
                      {q.options.map((opt, oi) => {
                        const isCorrect = oi === q.correctAnswer;
                        const isSelected = oi === selected;
                        return (
                          <div
                            key={oi}
                            className={`flex items-center gap-3 p-2 rounded-lg border ${
                              isCorrect ? 'border-emerald-500 bg-emerald-500/10' : 'border-white/10'
                            } ${isSelected ? 'bg-surface-700/60' : ''}`}
                          >
                            <div className={`w-3 h-3 rounded-full ${isSelected ? 'bg-cyan-400' : 'border border-white/20'}`} />
                            <div className="text-sm text-slate-200 flex-1">{opt}</div>
                            {isCorrect && (
                              <span className="text-xs text-emerald-300 font-semibold">Correct</span>
                            )}
                            {isSelected && !isCorrect && (
                              <span className="text-xs text-amber-300 font-semibold">Your answer</span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
