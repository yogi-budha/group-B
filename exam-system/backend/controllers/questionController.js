const Question = require('../models/Question');
const Exam = require('../models/Exam');

exports.addQuestion = async (req, res) => {
  try {
    const { examId, question, options, correctAnswer, marks, order } = req.body;
    const exam = await Exam.findById(examId);
    if (!exam) return res.status(404).json({ message: 'Exam not found' });
    if (exam.teacherId.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not authorized' });
    }
    const q = await Question.create({ examId, question, options, correctAnswer, marks, order });
    // Update total marks
    await Exam.findByIdAndUpdate(examId, { $inc: { totalMarks: marks || 1 } });
    res.status(201).json(q);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.addBulkQuestions = async (req, res) => {
  try {
    const { examId, questions } = req.body;
    const exam = await Exam.findById(examId);
    if (!exam) return res.status(404).json({ message: 'Exam not found' });
    const withExamId = questions.map((q, i) => ({ ...q, examId, order: q.order || i }));
    const created = await Question.insertMany(withExamId);
    const totalMarks = questions.reduce((sum, q) => sum + (q.marks || 1), 0);
    await Exam.findByIdAndUpdate(examId, { $inc: { totalMarks } });
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updateQuestion = async (req, res) => {
  try {
    const q = await Question.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!q) return res.status(404).json({ message: 'Question not found' });
    res.json(q);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteQuestion = async (req, res) => {
  try {
    const q = await Question.findByIdAndDelete(req.params.id);
    if (!q) return res.status(404).json({ message: 'Question not found' });
    await Exam.findByIdAndUpdate(q.examId, { $inc: { totalMarks: -(q.marks || 1) } });
    res.json({ message: 'Question deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
