const Result = require('../models/Result');
const Exam = require('../models/Exam');
const Question = require('../models/Question');

exports.submitExam = async (req, res) => {
  try {
    const { examId, answers, timeTaken, autoSubmitted } = req.body;
    const existing = await Result.findOne({ studentId: req.user._id, examId });

    const questions = await Question.find({ examId });
    const exam = await Exam.findById(examId);
    if (!exam) return res.status(404).json({ message: 'Exam not found' });

    let score = 0;
    const processedAnswers = answers.map(a => {
      const question = questions.find(q => q._id.toString() === a.questionId);
      if (question && question.correctAnswer === a.selectedOption) {
        score += question.marks || 1;
      }
      return { questionId: a.questionId, selectedOption: a.selectedOption };
    });

    const totalMarks = exam.totalMarks || questions.length;
    const percentage = totalMarks > 0 ? Math.round((score / totalMarks) * 100) : 0;
    const passed = percentage >= (exam.passingMarks || 50);

    const resultData = {
      studentId: req.user._id,
      examId,
      answers: processedAnswers,
      score,
      totalMarks,
      percentage,
      passed,
      timeTaken: timeTaken || 0,
      autoSubmitted: autoSubmitted || false,
      submittedAt: new Date()
    };

    if (existing) {
      const updated = await Result.findByIdAndUpdate(existing._id, resultData, { new: true });
      return res.status(200).json({ ...updated.toObject(), alreadySubmitted: true });
    }

    const result = await Result.create(resultData);
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getMyResults = async (req, res) => {
  try {
    const results = await Result.find({ studentId: req.user._id })
      .populate('examId', 'title duration totalMarks')
      .sort({ submittedAt: -1 });
    res.json(results);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getExamResults = async (req, res) => {
  try {
    const results = await Result.find({ examId: req.params.examId })
      .populate('studentId', 'name email')
      .sort({ score: -1 });
    res.json(results);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getAllResults = async (req, res) => {
  try {
    const results = await Result.find()
      .populate('studentId', 'name email')
      .populate('examId', 'title')
      .sort({ submittedAt: -1 })
      .limit(100);
    res.json(results);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getResultById = async (req, res) => {
  try {
    const result = await Result.findById(req.params.id)
      .populate('examId', 'title duration totalMarks passingMarks')
      .populate('studentId', 'name email');
    if (!result) return res.status(404).json({ message: 'Result not found' });
    // Only allow the student themselves, teachers, or admins
    if (result.studentId._id.toString() !== req.user._id.toString() && req.user.role === 'student') {
      return res.status(403).json({ message: 'Access denied' });
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
