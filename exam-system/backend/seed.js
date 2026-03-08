const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const User = require('./models/User');
const Exam = require('./models/Exam');
const Question = require('./models/Question');

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/examSystem';

async function seed() {
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB');

  // Clear existing data
  await User.deleteMany({});
  await Exam.deleteMany({});
  await Question.deleteMany({});

  // Create users
  const admin = await User.create({ name: 'Admin User', email: 'admin@exam.com', password: 'admin123', role: 'admin' });
  const teacher = await User.create({ name: 'Dr. Jane Smith', email: 'teacher@exam.com', password: 'teacher123', role: 'teacher' });
  const student = await User.create({ name: 'John Student', email: 'student@exam.com', password: 'student123', role: 'student' });
  const student2 = await User.create({ name: 'Alice Doe', email: 'alice@exam.com', password: 'student123', role: 'student' });

  console.log('Users created');

  // Create exam
  const now = new Date();
  const startTime = new Date(now.getTime() - 60 * 60 * 1000); // 1 hour ago
  const endTime = new Date(now.getTime() + 5 * 60 * 60 * 1000); // 5 hours from now

  const exam = await Exam.create({
    title: 'Introduction to Computer Science',
    description: 'Fundamental concepts of computer science and programming.',
    teacherId: teacher._id,
    duration: 60,
    startTime,
    endTime,
    totalMarks: 10,
    passingMarks: 60,
    isActive: true
  });

  const exam2 = await Exam.create({
    title: 'Data Structures & Algorithms',
    description: 'Arrays, linked lists, trees, sorting and searching algorithms.',
    teacherId: teacher._id,
    duration: 90,
    startTime: new Date(now.getTime() + 24 * 60 * 60 * 1000),
    endTime: new Date(now.getTime() + 28 * 60 * 60 * 1000),
    totalMarks: 20,
    passingMarks: 60,
    isActive: true
  });

  console.log('Exams created');

  // Create questions for exam 1
  const questions = [
    { examId: exam._id, question: 'What does CPU stand for?', options: ['Central Processing Unit', 'Computer Personal Unit', 'Central Personal User', 'Central Power Unit'], correctAnswer: 0, marks: 1, order: 0 },
    { examId: exam._id, question: 'Which data structure uses LIFO?', options: ['Queue', 'Array', 'Stack', 'Tree'], correctAnswer: 2, marks: 1, order: 1 },
    { examId: exam._id, question: 'What is the time complexity of binary search?', options: ['O(n)', 'O(log n)', 'O(n²)', 'O(1)'], correctAnswer: 1, marks: 1, order: 2 },
    { examId: exam._id, question: 'Which language is used for web styling?', options: ['HTML', 'JavaScript', 'Python', 'CSS'], correctAnswer: 3, marks: 1, order: 3 },
    { examId: exam._id, question: 'What is RAM?', options: ['Read Access Memory', 'Random Access Memory', 'Rapid Application Memory', 'Random Allocation Module'], correctAnswer: 1, marks: 1, order: 4 },
    { examId: exam._id, question: 'Which of these is an OOP concept?', options: ['Compilation', 'Inheritance', 'Partitioning', 'Fragmentation'], correctAnswer: 1, marks: 1, order: 5 },
    { examId: exam._id, question: 'HTTP stands for?', options: ['HyperText Transfer Protocol', 'Hyper Transfer Text Protocol', 'High Text Transport Protocol', 'None'], correctAnswer: 0, marks: 1, order: 6 },
    { examId: exam._id, question: 'Which is NOT a programming language?', options: ['Python', 'Java', 'HTML', 'C++'], correctAnswer: 2, marks: 1, order: 7 },
    { examId: exam._id, question: 'What does SQL stand for?', options: ['Structured Query Language', 'Simple Query Language', 'Structured Question Logic', 'System Query Layer'], correctAnswer: 0, marks: 1, order: 8 },
    { examId: exam._id, question: 'Which is a version control system?', options: ['Docker', 'Git', 'Linux', 'MongoDB'], correctAnswer: 1, marks: 1, order: 9 },
  ];

  await Question.insertMany(questions);
  console.log('Questions created');

  console.log('\n✅ Seed complete!');
  console.log('═══════════════════════════════');
  console.log('Demo Credentials:');
  console.log('Admin    → admin@exam.com    / admin123');
  console.log('Teacher  → teacher@exam.com  / teacher123');
  console.log('Student  → student@exam.com  / student123');
  console.log('═══════════════════════════════\n');

  await mongoose.disconnect();
}

seed().catch(err => { console.error(err); process.exit(1); });
