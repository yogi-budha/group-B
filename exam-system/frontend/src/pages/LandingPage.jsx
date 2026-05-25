import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';

const steps = [
  { step: '01', title: 'Register & Login', desc: 'Students and teachers create accounts. Admins manage the entire platform.' },
  { step: '02', title: 'Mode Training Check', desc: 'Before exam, system verifies webcam, face detection, lighting, microphone and browser.' },
  { step: '03', title: 'Take Secure Exam', desc: 'Exam runs in fullscreen with continuous AI monitoring. Violations are logged in real-time.' },
  { step: '04', title: 'Instant Results', desc: 'Auto-graded results with detailed violation report sent to teachers and admins.' },
];

export default function LandingPage() {

  useEffect(() => {
    // simplified landing page; no animated background needed
    return undefined;
  }, []);

  return (
    <div className="min-h-screen bg-white text-slate-900 overflow-x-hidden">
      {/* Navbar */}
      <nav className="relative z-10 flex items-center justify-between px-6 py-5 md:px-16 border-b border-slate-200 bg-white">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-cyan-600 flex items-center justify-center text-white font-bold text-sm">
            EX
          </div>
          <span className="text-lg font-bold text-slate-900 tracking-tight">ExamShield<span className="text-cyan-600">AI</span></span>
        </div>
        <div className="flex items-center gap-4">
          <Link to="/login" className="text-slate-600 hover:text-slate-900 transition-colors text-sm font-medium">Sign In</Link>
          <Link to="/register" className="bg-cyan-600 hover:bg-cyan-500 transition-all text-white text-sm font-semibold px-5 py-2 rounded-lg">
            Get Started
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section className="relative z-10 flex items-center justify-center px-6 text-center py-16">
        <div className="max-w-4xl mx-auto animate-fade-in">
          {/* Badge */}
          <h1 className="text-5xl md:text-7xl font-extrabold text-slate-900 mb-5 leading-tight tracking-tight">
            Exam Integrity,
            <br />
            <span className="text-cyan-600">Powered by AI</span>
          </h1>

          <p className="text-xl text-slate-600 mb-6 max-w-2xl mx-auto leading-relaxed">
            A next-generation online examination platform developed as a college project,
            integrating real-time AI proctoring, facial recognition, and automated cheating detection to ensure fair digital examinations.
          </p>

          <p className="text-sm text-slate-500 mb-10 max-w-2xl mx-auto leading-relaxed">
            A Final-Year Project Developed by 7th Semester Computer Engineering Students, Nepal
          </p>
        </div>

      </section>

      {/* How it works */}
      <section className="relative z-10 py-16 px-6 md:px-16">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-4xl font-bold text-slate-900 mb-4">How It Works</h2>
            <p className="text-slate-600">From registration to results in four simple steps.</p>
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            {steps.map((s) => (
              <div key={s.step} className="flex gap-5 glass-card p-7">
                <span className="text-5xl font-black text-cyan-500/20 leading-none mt-1 shrink-0 font-mono">{s.step}</span>
                <div>
                  <h4 className="text-white font-semibold text-lg mb-2">{s.title}</h4>
                  <p className="text-slate-400 text-sm leading-relaxed">{s.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Monitoring preview */}
      <section className="relative z-10 py-16 px-6 md:px-16 grid-bg">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-4xl font-bold text-slate-900 mb-4">Real-Time AI Monitoring</h2>
          <p className="text-slate-600 mb-8">Every exam session is monitored with these active checks:</p>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 max-w-2xl mx-auto">
            {[
              { label: 'Face Detection', status: 'Active', color: 'green' },
              { label: 'Multiple Faces', status: 'Monitoring', color: 'green' },
              { label: 'Tab Switching', status: 'Detected', color: 'green' },
              { label: 'Fullscreen Exit', status: 'Protected', color: 'green' },
              { label: 'Camera Status', status: 'Online', color: 'green' },
              { label: 'Movement', status: 'Analyzing', color: 'amber' },
            ].map((item) => (
              <div key={item.label} className="glass-card p-4 text-left">
                <div className="flex items-center gap-2 mb-1">
                  <span className={`status-dot ${item.color === 'green' ? 'active' : 'warning'}`} />
                  <span className="text-xs text-slate-400">{item.label}</span>
                </div>
                <div className={`text-sm font-semibold ${item.color === 'green' ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {item.status}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/5 py-8 px-6 text-center text-slate-600 text-sm">
        © 2026 ExamShieldAI · Built with React, Node.js & TensorFlow.js
      </footer>
    </div>
  );
}
