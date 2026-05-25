const Evidence = require('../models/Evidence');
const fs = require('fs');
const path = require('path');

exports.createEvidence = async (req, res) => {
  try {
    console.log('[EVIDENCE] createEvidence payload:', req.body);
    const { studentId, examId, eventId, violationId, evidenceType, filePath, fileSize, mimeType, cameraSource, eventType, description } = req.body;
    const evidence = await Evidence.create({
      studentId,
      examId,
      eventId,
      violationId,
      evidenceType,
      filePath,
      fileSize,
      mimeType,
      cameraSource: cameraSource || 'unknown',
      eventType,
      description,
      capturedAt: new Date(),
    });
    console.log('[EVIDENCE] Created evidence:', evidence._id.toString());
    res.status(201).json(evidence);
  } catch (err) {
    console.error('[EVIDENCE] createEvidence error:', err.message);
    res.status(400).json({ message: err.message });
  }
};

exports.getEvidenceByViolation = async (req, res) => {
  try {
    const { violationId } = req.params;
    const evidence = await Evidence.find({ violationId }).sort({ capturedAt: -1 });
    res.json(evidence);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getEvidenceByExam = async (req, res) => {
  try {
    const { examId } = req.params;
    const { limit = 50, skip = 0, evidenceType } = req.query;
    const filter = { examId, deletedAt: null };
    if (evidenceType) filter.evidenceType = evidenceType;

    const evidence = await Evidence.find(filter)
      .populate('studentId', 'name email')
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ capturedAt: -1 });

    const total = await Evidence.countDocuments(filter);
    res.json({ evidence, total, limit: parseInt(limit), skip: parseInt(skip) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getEvidenceByStudent = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { examId, limit = 50, skip = 0 } = req.query;
    const filter = { studentId, deletedAt: null };
    if (examId) filter.examId = examId;

    const evidence = await Evidence.find(filter)
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ capturedAt: -1 });

    const total = await Evidence.countDocuments(filter);
    res.json({ evidence, total, limit: parseInt(limit), skip: parseInt(skip) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getEvidenceById = async (req, res) => {
  try {
    const evidence = await Evidence.findById(req.params.id)
      .populate('studentId')
      .populate('examId')
      .populate('eventId')
      .populate('violationId');
    if (!evidence) return res.status(404).json({ message: 'Evidence not found' });
    res.json(evidence);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.downloadEvidence = async (req, res) => {
  try {
    const evidence = await Evidence.findById(req.params.id);
    if (!evidence) return res.status(404).json({ message: 'Evidence not found' });

    const filePath = path.join(__dirname, '..', evidence.filePath);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'Evidence file not found on disk' });
    }

    res.download(filePath, evidence.fileName || 'evidence');
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.verifyEvidence = async (req, res) => {
  try {
    const { id } = req.params;
    const { hash } = req.body;

    const evidence = await Evidence.findById(id);
    if (!evidence) return res.status(404).json({ message: 'Evidence not found' });

    const isValid = evidence.hash === hash;
    await Evidence.findByIdAndUpdate(id, { isVerified: isValid });

    res.json({ isValid, message: isValid ? 'Evidence verified' : 'Evidence verification failed' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.archiveEvidence = async (req, res) => {
  try {
    const evidence = await Evidence.findByIdAndUpdate(
      req.params.id,
      { archivedAt: new Date() },
      { new: true }
    );
    res.json(evidence);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.softDeleteEvidence = async (req, res) => {
  try {
    const evidence = await Evidence.findByIdAndUpdate(
      req.params.id,
      { deletedAt: new Date() },
      { new: true }
    );
    res.json({ message: 'Evidence soft deleted', evidence });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getEvidenceStats = async (req, res) => {
  try {
    const { examId } = req.query;
    const filter = { deletedAt: null };
    if (examId) filter.examId = examId;

    const stats = await Evidence.aggregate([
      { $match: filter },
      {
        $group: {
          _id: '$evidenceType',
          count: { $sum: 1 },
          totalSize: { $sum: '$fileSize' },
        },
      },
    ]);

    res.json(stats);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteEvidenceFile = async (req, res) => {
  try {
    const evidence = await Evidence.findById(req.params.id);
    if (!evidence) return res.status(404).json({ message: 'Evidence not found' });

    const filePath = path.join(__dirname, '..', evidence.filePath);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    await Evidence.findByIdAndDelete(req.params.id);
    res.json({ message: 'Evidence file and record deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
