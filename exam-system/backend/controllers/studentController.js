const Student = require('../models/Student');
const User = require('../models/User');

exports.createStudent = async (req, res) => {
  try {
    const { userId, studentId, notes } = req.body;
    const student = await Student.create({ userId, studentId, notes });
    res.status(201).json(student);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

exports.getStudentByUserId = async (req, res) => {
  try {
    const student = await Student.findOne({ userId: req.params.userId }).populate('userId');
    if (!student) return res.status(404).json({ message: 'Student not found' });
    res.json(student);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getStudentById = async (req, res) => {
  try {
    const student = await Student.findById(req.params.id).populate('userId');
    if (!student) return res.status(404).json({ message: 'Student not found' });
    res.json(student);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getAllStudents = async (req, res) => {
  try {
    const { riskLevel, flaggedOnly, limit = 50, skip = 0 } = req.query;
    const filter = {};
    if (riskLevel) filter.riskLevel = riskLevel;
    if (flaggedOnly === 'true') filter.flaggedForReview = true;

    const students = await Student.find(filter)
      .populate('userId')
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ createdAt: -1 });

    const total = await Student.countDocuments(filter);
    res.json({ students, total, limit: parseInt(limit), skip: parseInt(skip) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updateStudent = async (req, res) => {
  try {
    const { riskLevel, flaggedForReview, notes, suspiciousActivityCount } = req.body;
    const student = await Student.findByIdAndUpdate(
      req.params.id,
      {
        ...(riskLevel && { riskLevel }),
        ...(typeof flaggedForReview === 'boolean' && { flaggedForReview }),
        ...(notes !== undefined && { notes }),
        ...(suspiciousActivityCount !== undefined && { suspiciousActivityCount }),
        updatedAt: new Date(),
      },
      { new: true }
    ).populate('userId');
    res.json(student);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getStudentStats = async (req, res) => {
  try {
    const studentId = req.params.id;
    const Event = require('../models/Event');
    const Violation = require('../models/Violation');

    const [eventCount, violationCount, highSeverityViolations] = await Promise.all([
      Event.countDocuments({ studentId }),
      Violation.countDocuments({ studentId }),
      Violation.countDocuments({ studentId, severity: 'high' }),
    ]);

    res.json({
      eventCount,
      violationCount,
      highSeverityViolations,
      student: await Student.findById(studentId).populate('userId'),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.addDeviceToStudent = async (req, res) => {
  try {
    const { deviceId, deviceName, ipAddress } = req.body;
    const student = await Student.findByIdAndUpdate(
      req.params.id,
      {
        $push: {
          devices: {
            deviceId,
            deviceName,
            ipAddress,
            firstSeenAt: new Date(),
            lastSeenAt: new Date(),
          },
        },
        lastActivityAt: new Date(),
      },
      { new: true }
    );
    res.json(student);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteStudent = async (req, res) => {
  try {
    await Student.findByIdAndDelete(req.params.id);
    res.json({ message: 'Student deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
