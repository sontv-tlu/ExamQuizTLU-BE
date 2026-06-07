const Test = require('../models/Test');
const TestAttempt = require('../models/TestAttempt');
const User = require('../models/User');
const Class = require('../models/Class');
const { createExcelBuffer } = require('../services/excelService');
const { getAcademicYears } = require('../utils/academicYears');
const { success, error } = require('../utils/response');

exports.getScores = async (req, res) => {
  try {
    const { academicYear, semester, classId, testId } = req.query;

    if (!testId) {
      return error(res, 'Vui lòng chọn bài test');
    }

    const test = await Test.findById(testId).populate('classId', 'name');
    if (!test) {
      return error(res, 'Không tìm thấy bài test', 404);
    }

    if (academicYear && test.academicYear !== academicYear) {
      return error(res, 'Bài test không thuộc năm học đã chọn');
    }
    if (semester && test.semester !== parseInt(semester, 10)) {
      return error(res, 'Bài test không thuộc học kỳ đã chọn');
    }
    if (classId && test.classId._id.toString() !== classId) {
      return error(res, 'Bài test không thuộc lớp đã chọn');
    }

    const studentIds = test.studentIds;
    const students = await User.find({ _id: { $in: studentIds }, role: 'student' })
      .select('fullname studentCode username')
      .sort({ studentCode: 1 });

    const attempts = await TestAttempt.find({ testId, studentId: { $in: studentIds } });
    const attemptMap = {};
    attempts.forEach((a) => {
      attemptMap[a.studentId.toString()] = a;
    });

    const now = new Date();
    const Question = require('../models/Question');
    const questions = await Question.find({ testId: test._id });
    const totalQuestions = questions.length;

    const results = [];
    for (let i = 0; i < students.length; i++) {
      const student = students[i];
      let attempt = attemptMap[student._id.toString()];

      if (attempt && attempt.status === 'in_progress' && now > attempt.expireAt) {
        let correctCount = 0;
        const answerMap = {};
        attempt.answers.forEach((a) => {
          answerMap[a.questionId.toString()] = a.selected;
        });
        questions.forEach((q) => {
          const selected = answerMap[q._id.toString()];
          if (selected && selected.toUpperCase() === q.correctAnswer.toUpperCase()) {
            correctCount++;
          }
        });
        attempt.status = 'expired';
        attempt.correctCount = correctCount;
        attempt.totalQuestions = totalQuestions;
        attempt.score = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 10 * 100) / 100 : 0;
        attempt.submittedAt = attempt.submittedAt || now;
        await attempt.save();
      }

      results.push({
        stt: i + 1,
        studentId: student._id,
        studentCode: student.studentCode,
        fullname: student.fullname,
        correctCount: attempt?.correctCount ?? 0,
        totalQuestions: attempt?.totalQuestions ?? totalQuestions,
        score: attempt?.score ?? 0,
        status: attempt?.status || 'not_started',
        startAt: attempt?.startAt || null,
        submittedAt: attempt?.submittedAt || null,
      });
    }

    return success(res, {
      test: {
        name: test.name,
        className: test.classId?.name,
        academicYear: test.academicYear,
        semester: test.semester,
      },
      scores: results,
    });
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.exportScores = async (req, res) => {
  try {
    const { academicYear, semester, classId, testId } = req.query;

    if (!testId) {
      return error(res, 'Vui lòng chọn bài test');
    }

    const test = await Test.findById(testId);
    if (!test) {
      return error(res, 'Không tìm thấy bài test', 404);
    }

    const students = await User.find({ _id: { $in: test.studentIds }, role: 'student' })
      .select('fullname studentCode')
      .sort({ studentCode: 1 });

    const attempts = await TestAttempt.find({ testId });
    const attemptMap = {};
    attempts.forEach((a) => {
      attemptMap[a.studentId.toString()] = a;
    });

    const Question = require('../models/Question');
    const totalQuestions = await Question.countDocuments({ testId });

    const formatDateTime = (date) => {
      if (!date) return '';
      return new Date(date).toLocaleString('vi-VN');
    };

    const exportData = students.map((student, i) => {
      const attempt = attemptMap[student._id.toString()];
      return {
        'Số thứ tự': i + 1,
        'Mã sinh viên': student.studentCode,
        'Họ và tên': student.fullname,
        'Số câu đúng': attempt?.correctCount ?? 0,
        'Tổng số câu': attempt?.totalQuestions ?? totalQuestions,
        'Điểm (thang 10)': attempt?.score ?? 0,
        'Trạng thái': attempt?.status || 'Chưa làm',
        'Thời gian bắt đầu': formatDateTime(attempt?.startAt),
        'Thời gian nộp bài': formatDateTime(attempt?.submittedAt),
      };
    });

    const buffer = createExcelBuffer(exportData, 'Điểm');

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=diem_${test.name.replace(/\s+/g, '_')}.xlsx`);
    return res.send(buffer);
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.getFilterOptions = async (req, res) => {
  try {
    const classes = await Class.find().select('name academicYear semester').sort({ academicYear: -1, semester: -1 });
    const tests = await Test.find().select('name academicYear semester classId').populate('classId', 'name');

    const academicYears = getAcademicYears(2026, 10);

    return success(res, { academicYears, classes, tests });
  } catch (err) {
    return error(res, err.message, 500);
  }
};

const getOptionText = (options, key) => {
  if (!key) return '';
  const opt = options.find((o) => o.key.toUpperCase() === key.toUpperCase());
  return opt ? `${opt.key}. ${opt.text}` : key;
};

exports.getAttemptDetail = async (req, res) => {
  try {
    const { testId, studentId } = req.query;

    if (!testId || !studentId) {
      return error(res, 'Vui lòng cung cấp testId và studentId');
    }

    const test = await Test.findById(testId);
    if (!test) {
      return error(res, 'Không tìm thấy bài test', 404);
    }

    const student = await User.findOne({ _id: studentId, role: 'student' }).select('fullname studentCode');
    if (!student) {
      return error(res, 'Không tìm thấy sinh viên', 404);
    }

    const Question = require('../models/Question');
    let attempt = await TestAttempt.findOne({ testId, studentId });

    if (!attempt) {
      return error(res, 'Sinh viên chưa làm bài test này', 404);
    }

    const now = new Date();
    if (attempt.status === 'in_progress' && now > attempt.expireAt) {
      const questions = await Question.find({ testId });
      let correctCount = 0;
      const answerMap = {};
      attempt.answers.forEach((a) => {
        answerMap[a.questionId.toString()] = a.selected;
      });
      questions.forEach((q) => {
        const selected = answerMap[q._id.toString()];
        if (selected && selected.toUpperCase() === q.correctAnswer.toUpperCase()) {
          correctCount++;
        }
      });
      attempt.status = 'expired';
      attempt.correctCount = correctCount;
      attempt.totalQuestions = questions.length;
      attempt.score = questions.length > 0 ? Math.round((correctCount / questions.length) * 10 * 100) / 100 : 0;
      attempt.submittedAt = attempt.submittedAt || now;
      await attempt.save();
    }

    const questions = await Question.find({ testId }).sort({ order: 1 });
    const answerMap = {};
    attempt.answers.forEach((a) => {
      answerMap[a.questionId.toString()] = a.selected;
    });

    const questionDetails = questions.map((q) => {
      const studentAnswer = answerMap[q._id.toString()] || '';
      const isCorrect = studentAnswer && studentAnswer.toUpperCase() === q.correctAnswer.toUpperCase();
      return {
        _id: q._id,
        order: q.order,
        content: q.content,
        type: q.type,
        options: q.options,
        studentAnswer,
        studentAnswerText: studentAnswer ? getOptionText(q.options, studentAnswer) : 'Chưa trả lời',
        correctAnswer: q.correctAnswer,
        correctAnswerText: getOptionText(q.options, q.correctAnswer),
        isCorrect: Boolean(studentAnswer && isCorrect),
        isAnswered: Boolean(studentAnswer),
      };
    });

    return success(res, {
      student,
      test: { name: test.name },
      attempt: {
        score: attempt.score,
        correctCount: attempt.correctCount,
        totalQuestions: attempt.totalQuestions,
        status: attempt.status,
        startAt: attempt.startAt,
        submittedAt: attempt.submittedAt,
      },
      questions: questionDetails,
    });
  } catch (err) {
    return error(res, err.message, 500);
  }
};
