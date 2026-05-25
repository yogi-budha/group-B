const Exam = require('../models/Exam');
const Question = require('../models/Question');
const Result = require('../models/Result');
const Violation = require('../models/Violation');
const User = require('../models/User');

exports.createExam = async (req, res) => {
  try {
    console.log('[EXAM] createExam request by:', req.user?._id, req.user?.email);
    const { title, description, duration, startTime, endTime, passingMarks } = req.body;
    const exam = await Exam.create({
      title,
      description,
      duration,
      startTime,
      endTime,
      passingMarks,
      teacherId: req.user._id,
    });
    console.log('[EXAM] Created exam:', exam._id.toString());
    res.status(201).json(exam);
  } catch (err) {
    console.error('[EXAM] createExam error:', err.message);
    res.status(500).json({ message: err.message });
  }
};

exports.getExams = async (req, res) => {
  try {
    let query = {};
    if (req.user.role === 'teacher') query.teacherId = req.user._id;
    else if (req.user.role === 'student') query.isActive = true;

    const exams = await Exam.find(query)
      .populate('teacherId', 'name email')
      .sort({ createdAt: -1 });
    res.json(exams);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getExamById = async (req, res) => {
  try {
    const exam = await Exam.findById(req.params.id).populate('teacherId', 'name email');
    if (!exam) return res.status(404).json({ message: 'Exam not found' });
    res.json(exam);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updateExam = async (req, res) => {
  try {
    const exam = await Exam.findById(req.params.id);
    if (!exam) return res.status(404).json({ message: 'Exam not found' });
    if (exam.teacherId.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not authorized' });
    }
    const updated = await Exam.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteExam = async (req, res) => {
  try {
    const exam = await Exam.findById(req.params.id);
    if (!exam) return res.status(404).json({ message: 'Exam not found' });
    if (exam.teacherId.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not authorized' });
    }
    await Exam.findByIdAndDelete(req.params.id);
    await Question.deleteMany({ examId: req.params.id });
    res.json({ message: 'Exam deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getExamWithQuestions = async (req, res) => {
  try {
    const exam = await Exam.findById(req.params.id).populate('teacherId', 'name');
    if (!exam) return res.status(404).json({ message: 'Exam not found' });
    const questions = await Question.find({ examId: req.params.id }).sort({ order: 1 });
    // For students, hide correctAnswer
    const sanitized = req.user.role === 'student'
      ? questions.map(q => { const obj = q.toObject(); delete obj.correctAnswer; return obj; })
      : questions;
    res.json({ exam, questions: sanitized });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getExamDashboard = async (req, res) => {
  try {
    const examId = req.params.id;
    const exam = await Exam.findById(examId);
    if (!exam) return res.status(404).json({ message: 'Exam not found' });
    if (req.user.role === 'teacher' && exam.teacherId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to view this exam dashboard' });
    }

    // Total students in system
    const totalStudents = await User.countDocuments({ role: 'student' });

    // Students who submitted this exam
    const allResults = await Result.find({ examId }).populate('studentId', 'name email');
    const studentsCompleted = allResults.length;

    // Warnings by student
    const violations = await Violation.find({ examId }).populate('studentId', 'name');
    const flaggedStudents = new Set(violations.map(v => v.studentId?._id?.toString()).filter(Boolean));
    const studentsFlagged = flaggedStudents.size;

    // Active students = students who submitted in last 30 minutes (approx)
    const thirtyMinAgo = new Date(Date.now() - 1000 * 60 * 30);
    const activeStudents = await Result.countDocuments({ examId, submittedAt: { $gte: thirtyMinAgo } });

    // Bar chart: warning count per student (top 12)
    const warningsByStudentMap = {};
    violations.forEach(v => {
      const id = v.studentId?._id?.toString();
      const name = v.studentId?.name || 'Unknown';
      if (!id) return;
      if (!warningsByStudentMap[id]) warningsByStudentMap[id] = { name, count: 0 };
      warningsByStudentMap[id].count += 1;
    });
    const warningsByStudent = Object.values(warningsByStudentMap).sort((a, b) => b.count - a.count).slice(0, 12);

    // Line chart: exam completion over time (cumulative)
    const sortedResults = allResults.slice().sort((a, b) => new Date(a.submittedAt) - new Date(b.submittedAt));
    let cumulative = 0;
    const progressTimeline = sortedResults.map(r => ({
      time: r.submittedAt,
      count: ++cumulative
    }));

    // Recent violations
    const recentViolations = violations
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, 10)
      .map(v => ({
        student: v.studentId?.name || 'Unknown',
        type: v.type,
        timestamp: v.timestamp,
      }));

    res.json({
      totalStudents,
      studentsCompleted,
      studentsFlagged,
      activeStudents,
      warningsByStudent,
      progressTimeline,
      recentViolations
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
