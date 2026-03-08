import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';

const Shield = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-full h-full">
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
  </svg>
);

const Eye = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-full h-full">
    <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
  </svg>
);

const Brain = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-full h-full">
    <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 3v1.5M4.5 8.25H3m18 0h-1.5M4.5 12H3m18 0h-1.5m-15 3.75H3m18 0h-1.5M8.25 19.5V21M12 3v1.5m0 15V21m3.75-18v1.5m0 15V21m-9-1.5h10.5a2.25 2.25 0 002.25-2.25V6.75a2.25 2.25 0 00-2.25-2.25H6.75A2.25 2.25 0 004.5 6.75v10.5a2.25 2.25 0 002.25 2.25zm.75-12h9v9h-9v-9z" />
  </svg>
);

const features = [
  {
    icon: <Shield />,
    title: 'AI-Powered Proctoring',
    desc: 'Real-time face detection and behavioral analysis to ensure exam integrity. Multiple face detection, gaze tracking, and suspicious movement alerts.',
    color: '#06b6d4'
  },
  {
    icon: <Eye />,
    title: 'Advanced Threat Detection',
    desc: 'Automated detection of tab switching, fullscreen exits, camera blocking, and other cheating attempts with instant violation logging.',
    color: '#8b5cf6'
  },
  {
    icon: <Brain />,
    title: 'Smart Violation System',
    desc: 'Three-strike system with automatic exam submission on repeated violations. Real-time monitoring dashboard for administrators.',
    color: '#10b981'
  }
];

const steps = [
  { step: '01', title: 'Register & Login', desc: 'Students and teachers create accounts. Admins manage the entire platform.' },
  { step: '02', title: 'Mode Training Check', desc: 'Before exam, system verifies webcam, face detection, lighting, microphone and browser.' },
  { step: '03', title: 'Take Secure Exam', desc: 'Exam runs in fullscreen with continuous AI monitoring. Violations are logged in real-time.' },
  { step: '04', title: 'Instant Results', desc: 'Auto-graded results with detailed violation report sent to teachers and admins.' },
];

export default function LandingPage() {
  const heroRef = useRef(null);

  useEffect(() => {
    // Particle background
    const canvas = document.getElementById('particles');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const particles = Array.from({ length: 60 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.3,
      size: Math.random() * 2 + 0.5,
      opacity: Math.random() * 0.5 + 0.1,
    }));

    let animId;
    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0) p.x = canvas.width;
        if (p.x > canvas.width) p.x = 0;
        if (p.y < 0) p.y = canvas.height;
        if (p.y > canvas.height) p.y = 0;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(6, 182, 212, ${p.opacity})`;
        ctx.fill();
      });
      // Draw connections
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dist = Math.hypot(particles[i].x - particles[j].x, particles[i].y - particles[j].y);
          if (dist < 100) {
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = `rgba(6, 182, 212, ${0.1 * (1 - dist / 100)})`;
            ctx.lineWidth = 0.5;
            ctx.stroke();
          }
        }
      }
      animId = requestAnimationFrame(animate);
    };
    animate();

    const resize = () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight; };
    window.addEventListener('resize', resize);
    return () => { cancelAnimationFrame(animId); window.removeEventListener('resize', resize); };
  }, []);

  return (
    <div className="min-h-screen bg-surface-900 text-slate-100 overflow-x-hidden">
      {/* Particle canvas */}
      <canvas id="particles" className="fixed inset-0 pointer-events-none z-0" />

      {/* Navbar */}
      <nav className="relative z-10 flex items-center justify-between px-6 py-5 md:px-16 border-b border-white/5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-white font-bold text-sm">
            EX
          </div>
          <span className="text-lg font-bold text-white tracking-tight">ExamShield<span className="text-cyan-400">AI</span></span>
        </div>
        <div className="flex items-center gap-4">
          <Link to="/login" className="text-slate-400 hover:text-white transition-colors text-sm font-medium">Sign In</Link>
          <Link to="/register" className="bg-cyan-500 hover:bg-cyan-400 transition-all text-white text-sm font-semibold px-5 py-2 rounded-lg shadow-lg shadow-cyan-500/25">
            Get Started
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section ref={heroRef} className="relative z-10 min-h-screen flex items-center justify-center px-6 text-center pt-20 pb-32">
        <div className="max-w-4xl mx-auto animate-fade-in">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 bg-surface-600/50 border border-cyan-500/20 text-cyan-400 text-xs font-semibold px-4 py-2 rounded-full mb-8 backdrop-blur">
            <span className="status-dot active" />
            AI-Powered Secure Examination System
          </div>

          <h1 className="text-5xl md:text-7xl font-extrabold text-white mb-6 leading-tight tracking-tight">
            Exam Integrity,
            <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-blue-500">
              Powered by AI
            </span>
          </h1>

          <p className="text-xl text-slate-400 mb-12 max-w-2xl mx-auto leading-relaxed">
            A next-generation online examination platform with real-time AI proctoring,
            facial recognition, and automated threat detection.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link to="/register" className="btn-primary text-base px-8 py-4 rounded-xl inline-block">
              Start Free Today →
            </Link>
            <Link to="/login" className="bg-surface-600/50 border border-white/10 hover:border-cyan-500/40 text-white text-base font-semibold px-8 py-4 rounded-xl transition-all backdrop-blur">
              Sign In
            </Link>
          </div>

          {/* Stats */}
          <div className="mt-20 grid grid-cols-3 gap-8 max-w-lg mx-auto">
            {[['99.9%', 'Accuracy'], ['< 100ms', 'Detection'], ['3-Strike', 'System']].map(([val, label]) => (
              <div key={label} className="text-center">
                <div className="text-2xl font-bold text-cyan-400">{val}</div>
                <div className="text-xs text-slate-500 mt-1">{label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Floating UI preview */}
        <div className="absolute bottom-10 left-1/2 -translate-x-1/2 hidden lg:flex items-center gap-3 glass-card px-6 py-3 text-xs text-slate-400">
          <div className="status-dot active" />
          Live monitoring active · Face detected · All systems operational
        </div>
      </section>

      {/* Features */}
      <section className="relative z-10 py-24 px-6 md:px-16 grid-bg">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-bold text-white mb-4">Enterprise-Grade Security</h2>
            <p className="text-slate-400 max-w-xl mx-auto">Every exam is protected by multiple layers of AI-driven monitoring and behavioral analysis.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {features.map((f) => (
              <div key={f.title} className="glass-card p-8 hover:border-cyan-500/30 transition-all group">
                <div className="w-12 h-12 mb-6 rounded-xl flex items-center justify-center" style={{ background: `${f.color}20`, color: f.color }}>
                  {f.icon}
                </div>
                <h3 className="text-lg font-bold text-white mb-3">{f.title}</h3>
                <p className="text-slate-400 text-sm leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="relative z-10 py-24 px-6 md:px-16">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl font-bold text-white mb-4">How It Works</h2>
            <p className="text-slate-400">From registration to results in four simple steps.</p>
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
      <section className="relative z-10 py-24 px-6 md:px-16 grid-bg">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-4xl font-bold text-white mb-4">Real-Time AI Monitoring</h2>
          <p className="text-slate-400 mb-12">Every exam session is monitored with these active checks:</p>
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

      {/* CTA */}
      <section className="relative z-10 py-24 px-6 text-center">
        <div className="max-w-2xl mx-auto">
          <h2 className="text-4xl font-bold text-white mb-6">Ready to Secure Your Exams?</h2>
          <p className="text-slate-400 mb-10">Join thousands of educators using ExamShieldAI for tamper-proof assessments.</p>
          <div className="flex gap-4 justify-center">
            <Link to="/register?role=teacher" className="btn-primary text-base px-8 py-4 rounded-xl">
              I'm a Teacher
            </Link>
            <Link to="/register?role=student" className="bg-surface-600 border border-white/10 hover:border-cyan-500/30 text-white text-base font-semibold px-8 py-4 rounded-xl transition-all">
              I'm a Student
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/5 py-8 px-6 text-center text-slate-600 text-sm">
        © 2024 ExamShieldAI · Built with React, Node.js & TensorFlow.js
      </footer>
    </div>
  );
}
