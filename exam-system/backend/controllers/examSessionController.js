const ExamSession = require('../models/ExamSession');
const Event = require('../models/Event');
const Exam = require('../models/Exam');
const User = require('../models/User');

exports.createExamSession = async (req, res) => {
  const startTime = Date.now();
  try {
    const { studentId, examId, resultId, startTime: requestStartTime, ipAddress, userAgent, deviceId } = req.body;
    
    console.log('\n[CREATE_EXAM_SESSION] ========== START ==========');
    console.log('[CREATE_EXAM_SESSION] Timestamp:', new Date().toISOString());
    console.log('[CREATE_EXAM_SESSION] Request from IP:', req.ip);
    console.log('[CREATE_EXAM_SESSION] Payload received:', {
      studentId: studentId ? 'provided' : 'MISSING',
      examId: examId ? 'provided' : 'MISSING',
      resultId: resultId ? 'provided' : 'MISSING',
      ipAddress,
      deviceId,
    });

    // Validate required fields
    console.log('[CREATE_EXAM_SESSION] Step 1: Validating required fields...');
    if (!studentId) {
      console.error('[CREATE_EXAM_SESSION] ❌ VALIDATION FAILED: Student ID is required');
      return res.status(400).json({ 
        message: 'Session creation failed: Student ID is required',
        code: 'MISSING_STUDENT_ID'
      });
    }
    if (!examId) {
      console.error('[CREATE_EXAM_SESSION] ❌ VALIDATION FAILED: Exam ID is required');
      return res.status(400).json({ 
        message: 'Session creation failed: Exam ID is required',
        code: 'MISSING_EXAM_ID'
      });
    }
    console.log('[CREATE_EXAM_SESSION] ✓ Required fields present');

    // Validate ObjectIds format
    console.log('[CREATE_EXAM_SESSION] Step 2: Validating ObjectID format...');
    const mongoose = require('mongoose');
    if (!mongoose.Types.ObjectId.isValid(studentId)) {
      console.error('[CREATE_EXAM_SESSION] ❌ VALIDATION FAILED: Invalid student ID format:', studentId);
      return res.status(400).json({ 
        message: 'Session creation failed: Invalid student ID format',
        code: 'INVALID_STUDENT_ID'
      });
    }
    if (!mongoose.Types.ObjectId.isValid(examId)) {
      console.error('[CREATE_EXAM_SESSION] ❌ VALIDATION FAILED: Invalid exam ID format:', examId);
      return res.status(400).json({ 
        message: 'Session creation failed: Invalid exam ID format',
        code: 'INVALID_EXAM_ID'
      });
    }
    console.log('[CREATE_EXAM_SESSION] ✓ ObjectID format valid');

    // Verify student exists
    console.log('[CREATE_EXAM_SESSION] Step 3: Verifying student exists...');
    console.log('[CREATE_EXAM_SESSION] Looking up User:', studentId);
    const student = await User.findById(studentId);
    if (!student) {
      console.error('[CREATE_EXAM_SESSION] ❌ VALIDATION FAILED: Student not found');
      console.error('[CREATE_EXAM_SESSION] Searched ID:', studentId);
      return res.status(404).json({ 
        message: 'Session creation failed: Student record not found',
        code: 'STUDENT_NOT_FOUND'
      });
    }
    console.log('[CREATE_EXAM_SESSION] ✓ Student verified:', {
      id: student._id,
      name: student.name,
      email: student.email,
      role: student.role,
      isActive: student.isActive
    });

    if (!student.isActive) {
      console.error('[CREATE_EXAM_SESSION] ❌ VALIDATION FAILED: Student account is inactive');
      return res.status(403).json({ 
        message: 'Session creation failed: Student account is inactive',
        code: 'STUDENT_INACTIVE'
      });
    }

    // Verify exam exists
    console.log('[CREATE_EXAM_SESSION] Step 4: Verifying exam exists...');
    console.log('[CREATE_EXAM_SESSION] Looking up Exam:', examId);
    const exam = await Exam.findById(examId);
    if (!exam) {
      console.error('[CREATE_EXAM_SESSION] ❌ VALIDATION FAILED: Exam not found');
      console.error('[CREATE_EXAM_SESSION] Searched ID:', examId);
      return res.status(404).json({ 
        message: 'Session creation failed: Exam not found',
        code: 'EXAM_NOT_FOUND'
      });
    }
    console.log('[CREATE_EXAM_SESSION] ✓ Exam verified:', {
      id: exam._id,
      title: exam.title,
      duration: exam.duration,
      questionsCount: exam.questions?.length || 0
    });

    // Create exam session document
    console.log('[CREATE_EXAM_SESSION] Step 5: Creating exam session in database...');
    const sessionData = {
      studentId,
      examId,
      resultId: resultId || null,
      startTime: requestStartTime ? new Date(requestStartTime) : new Date(),
      ipAddress: ipAddress || req.ip || 'unknown',
      userAgent: userAgent || 'unknown',
      deviceId: deviceId || `device-${Date.now()}`,
      sessionStatus: 'active',
      frontCameraActive: true,
      plannedDuration: exam.duration * 60, // Convert minutes to seconds
    };

    console.log('[CREATE_EXAM_SESSION] Session data to insert:', {
      studentId: sessionData.studentId,
      examId: sessionData.examId,
      startTime: sessionData.startTime.toISOString(),
      deviceId: sessionData.deviceId,
      sessionStatus: sessionData.sessionStatus,
    });

    let session;
    try {
      session = await ExamSession.create(sessionData);
      console.log('[CREATE_EXAM_SESSION] ✓ Session document created:', {
        sessionId: session._id,
        status: session.sessionStatus,
        createdAt: session.createdAt
      });
    } catch (dbErr) {
      console.error('[CREATE_EXAM_SESSION] ❌ DATABASE ERROR creating session:', dbErr.message);
      console.error('[CREATE_EXAM_SESSION] Error code:', dbErr.code);
      console.error('[CREATE_EXAM_SESSION] Error details:', dbErr.errors || dbErr);
      
      // Handle duplicate key error
      if (dbErr.code === 11000) {
        return res.status(400).json({ 
          message: 'Session creation failed: Duplicate session. Student may already have an active session.',
          code: 'DUPLICATE_SESSION'
        });
      }
      
      // Handle validation error
      if (dbErr.name === 'ValidationError') {
        const missingFields = Object.keys(dbErr.errors || {}).join(', ');
        return res.status(400).json({ 
          message: `Session creation failed: Missing or invalid fields: ${missingFields}`,
          code: 'VALIDATION_ERROR'
        });
      }
      
      throw dbErr;
    }

    // Generate phone camera session code
    console.log('[CREATE_EXAM_SESSION] Step 6: Generating phone session code...');
    let phoneSessionCode;
    try {
      phoneSessionCode = sessionCodeManager.createSession(
        session._id.toString(),
        examId,
        studentId
      );
      console.log('[CREATE_EXAM_SESSION] ✓ Phone session code generated:', {
        code: phoneSessionCode.code,
        expiresAt: phoneSessionCode.expiresAt
      });
    } catch (codeErr) {
      console.warn('[CREATE_EXAM_SESSION] ⚠ Warning: Phone code generation failed:', codeErr.message);
      console.warn('[CREATE_EXAM_SESSION] Continuing without phone code');
      phoneSessionCode = { code: null, expiresAt: null };
    }

    const duration = Date.now() - startTime;
    console.log('[CREATE_EXAM_SESSION] ✓ SUCCESS: Session creation complete');
    console.log('[CREATE_EXAM_SESSION] Duration:', `${duration}ms`);
    console.log('[CREATE_EXAM_SESSION] ========== END ==========\n');

    res.status(201).json({
      _id: session._id,
      studentId: session.studentId,
      examId: session.examId,
      sessionStatus: session.sessionStatus,
      startTime: session.startTime,
      ipAddress: session.ipAddress,
      deviceId: session.deviceId,
      frontCameraActive: session.frontCameraActive,
      phoneSessionCode: phoneSessionCode.code,
      phoneSessionExpiry: phoneSessionCode.expiresAt,
    });

  } catch (err) {
    const duration = Date.now() - startTime;
    console.error('\n[CREATE_EXAM_SESSION] ========== EXCEPTION ==========');
    console.error('[CREATE_EXAM_SESSION] Error type:', err?.constructor?.name);
    console.error('[CREATE_EXAM_SESSION] Error message:', err?.message);
    console.error('[CREATE_EXAM_SESSION] Error code:', err?.code);
    console.error('[CREATE_EXAM_SESSION] Duration:', `${duration}ms`);
    console.error('[CREATE_EXAM_SESSION] Stack trace:', err?.stack);
    console.error('[CREATE_EXAM_SESSION] Full error:', err);
    console.error('[CREATE_EXAM_SESSION] ========== END ==========\n');

    res.status(500).json({ 
      message: 'Server error: Could not create exam session. Please try again later.',
      code: 'SERVER_ERROR',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
};
exports.getSessionById = async (req, res) => {
  try {
    const session = await ExamSession.findById(req.params.id)
      .populate('studentId', 'name email')
      .populate('examId', 'title duration')
      .populate('resultId');
    if (!session) return res.status(404).json({ message: 'Exam session not found' });
    res.json(session);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getSessionsByStudent = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { limit = 50, skip = 0, status } = req.query;
    const filter = { studentId };
    if (status) filter.sessionStatus = status;

    const sessions = await ExamSession.find(filter)
      .populate('examId', 'title')
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ startTime: -1 });

    const total = await ExamSession.countDocuments(filter);
    res.json({ sessions, total, limit: parseInt(limit), skip: parseInt(skip) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getSessionsByExam = async (req, res) => {
  try {
    const { examId } = req.params;
    const { limit = 50, skip = 0, status, requiresReview } = req.query;
    const filter = { examId };
    if (status) filter.sessionStatus = status;
    if (requiresReview === 'true') filter.requiresReview = true;

    const sessions = await ExamSession.find(filter)
      .populate('studentId', 'name email')
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ startTime: -1 });

    const total = await ExamSession.countDocuments(filter);
    res.json({ sessions, total, limit: parseInt(limit), skip: parseInt(skip) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updateSessionStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { sessionStatus, endTime, autoSubmitted, submissionReason, requiresReview, reviewNotes } = req.body;

    const update = { updatedAt: new Date() };
    if (sessionStatus) {
      update.sessionStatus = sessionStatus;
      if (sessionStatus === 'flagged') {
        update.requiresReview = true;
      }
    }
    if (requiresReview !== undefined) update.requiresReview = requiresReview;
    if (reviewNotes !== undefined) update.reviewNotes = reviewNotes;
    if (autoSubmitted !== undefined) update.autoSubmitted = autoSubmitted;
    if (submissionReason !== undefined) update.submissionReason = submissionReason;

    if (endTime) {
      update.endTime = endTime;
      const session = await ExamSession.findById(id);
      if (session && session.startTime) {
        update.actualDuration = Math.floor((new Date(endTime) - new Date(session.startTime)) / 1000);
      }
    }

    const session = await ExamSession.findByIdAndUpdate(id, update, { new: true });

    if (session) {
      const studentId = session.studentId;
      const examId = session.examId;
      const reason = session.submissionReason || submissionReason;
      const endType = reason?.includes('elimination') ? 'eliminated'
        : reason?.includes('termination') ? 'terminated'
        : null;

      if (endType) {
        await Event.create({
          studentId,
          examId,
          examSessionId: session._id,
          eventType: `teacher_${endType}`,
          category: 'system',
          cameraSource: 'unknown',
          confidence: 0,
          severity: 'high',
          isSuspicious: true,
          details: `Teacher ${endType} the exam session.${reason ? ` Reason: ${reason}` : ''}`,
          timestamp: update.endTime || new Date(),
        });

        if (req.io) {
          req.io.to(`user-${studentId}`).emit('session-ended', {
            sessionId: session._id,
            examId,
            studentId,
            endType,
            submissionReason: reason,
            timestamp: update.endTime || new Date(),
          });
        }
      }
    }

    res.json(session);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.updateSessionViolationCount = async (req, res) => {
  try {
    const { id } = req.params;
    const { totalEvents, suspiciousEventCount, violationCount, warningCount, highSeverityViolations, anomalyScore } = req.body;

    const session = await ExamSession.findByIdAndUpdate(
      id,
      {
        ...(totalEvents !== undefined && { totalEvents }),
        ...(suspiciousEventCount !== undefined && { suspiciousEventCount }),
        ...(violationCount !== undefined && { violationCount }),
        ...(warningCount !== undefined && { warningCount }),
        ...(highSeverityViolations !== undefined && { highSeverityViolations }),
        ...(anomalyScore !== undefined && { anomalyScore }),
        updatedAt: new Date(),
      },
      { new: true }
    );

    res.json(session);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ✅ NEW: General session update method for camera status, URLs, and other fields
exports.updateSession = async (req, res) => {
  try {
    const { id } = req.params;
    const { sideCameraActive, sideCameraUrl, sideCameraConnectedAt, frontCameraActive, frontCameraUrl } = req.body;

    // ─────────────────────────────────────────────────────────────────────────
    // Build update object only with provided fields
    // ─────────────────────────────────────────────────────────────────────────
    const update = { updatedAt: new Date() };
    
    // ✅ Side camera status update
    if (sideCameraActive !== undefined) {
      update.sideCameraActive = sideCameraActive;
      console.log(`[EXAM_SESSION] Side camera status: ${sideCameraActive ? '✅ ACTIVE' : '❌ INACTIVE'}`);
    }
    if (sideCameraUrl !== undefined) {
      update.sideCameraUrl = sideCameraUrl;
    }
    if (sideCameraConnectedAt !== undefined) {
      update.sideCameraConnectedAt = sideCameraConnectedAt;
    }
    
    // Front camera status update (for future use)
    if (frontCameraActive !== undefined) {
      update.frontCameraActive = frontCameraActive;
    }
    if (frontCameraUrl !== undefined) {
      update.frontCameraUrl = frontCameraUrl;
    }

    // Update session in database
    const session = await ExamSession.findByIdAndUpdate(id, update, { new: true });

    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    // Log the update
    console.log('[EXAM_SESSION] Updated:', {
      sessionId: id,
      sideCameraActive: update.sideCameraActive,
      sideCameraUrl: update.sideCameraUrl ? '***' : undefined,
    });

    res.json(session);
  } catch (err) {
    console.error('[EXAM_SESSION] Update failed:', err.message);
    res.status(500).json({ message: err.message });
  }
};

exports.flagSessionForReview = async (req, res) => {
  try {
    const { id } = req.params;
    const { reviewNotes } = req.body;

    const session = await ExamSession.findByIdAndUpdate(
      id,
      {
        requiresReview: true,
        reviewNotes,
        updatedAt: new Date(),
      },
      { new: true }
    );

    res.json(session);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.submitSessionReview = async (req, res) => {
  try {
    const { id } = req.params;
    const { reviewNotes, status } = req.body;

    const session = await ExamSession.findByIdAndUpdate(
      id,
      {
        reviewedBy: req.user._id,
        reviewedAt: new Date(),
        reviewNotes,
        ...(status && { sessionStatus: status }),
        updatedAt: new Date(),
      },
      { new: true }
    ).populate('reviewedBy', 'name email');

    res.json(session);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getSessionStats = async (req, res) => {
  try {
    const { examId } = req.query;
    const filter = {};
    if (examId) filter.examId = examId;

    const [totalSessions, completedSessions, flaggedSessions, avgAnomalyScore, avgViolations] = await Promise.all([
      ExamSession.countDocuments(filter),
      ExamSession.countDocuments({ ...filter, sessionStatus: { $in: ['completed', 'submitted'] } }),
      ExamSession.countDocuments({ ...filter, requiresReview: true }),
      ExamSession.aggregate([
        { $match: filter },
        { $group: { _id: null, avgScore: { $avg: '$anomalyScore' } } },
      ]),
      ExamSession.aggregate([
        { $match: filter },
        { $group: { _id: null, avgViolations: { $avg: '$violationCount' } } },
      ]),
    ]);

    res.json({
      totalSessions,
      completedSessions,
      flaggedSessions,
      completionRate: totalSessions > 0 ? ((completedSessions / totalSessions) * 100).toFixed(2) : 0,
      reviewRate: totalSessions > 0 ? ((flaggedSessions / totalSessions) * 100).toFixed(2) : 0,
      avgAnomalyScore: avgAnomalyScore[0]?.avgScore || 0,
      avgViolationsPerSession: avgViolations[0]?.avgViolations || 0,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getPendingReviews = async (req, res) => {
  try {
    const { limit = 50, skip = 0 } = req.query;
    const sessions = await ExamSession.find({ requiresReview: true, reviewedAt: null })
      .populate('studentId', 'name email')
      .populate('examId', 'title')
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ updatedAt: -1 });

    const total = await ExamSession.countDocuments({ requiresReview: true, reviewedAt: null });
    res.json({ sessions, total, limit: parseInt(limit), skip: parseInt(skip) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.deleteSession = async (req, res) => {
  try {
    await ExamSession.findByIdAndDelete(req.params.id);
    res.json({ message: 'Exam session deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
