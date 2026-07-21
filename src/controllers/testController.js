const Test = require('../models/Test');
const Question = require('../models/Question');
const User = require('../models/User');
const Import = require('../models/Import');
const { parseExcelBuffer, getRowValue } = require('../services/excelService');
const { isEmptyRow, parseQuestionImportRow } = require('../services/questionImportParser');
const { success, error } = require('../utils/response');

exports.getTests = async (req, res) => {
  try {
    const { academicYear, semester, classId } = req.query;
    const filter = {};

    if (academicYear) filter.academicYear = academicYear;
    if (semester) filter.semester = parseInt(semester, 10);
    if (classId) filter.classId = classId;

    const tests = await Test.find(filter)
      .populate('classId', 'name')
      .populate('createdBy', 'fullname')
      .sort({ createdAt: -1 });

    const result = tests.map((test, index) => ({
      _id: test._id,
      stt: index + 1,
      name: test.name,
      className: test.classId?.name || '',
      classId: test.classId?._id,
      academicYear: test.academicYear,
      semester: test.semester,
      duration: test.duration,
      startTime: test.startTime,
      endTime: test.endTime,
      questionCount: test.questionIds.length,
      studentCount: test.studentIds.length,
      createdBy: test.createdBy,
      createdAt: test.createdAt,
    }));

    return success(res, result);
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.getTestById = async (req, res) => {
  try {
    const test = await Test.findById(req.params.id)
      .populate('classId', 'name academicYear semester')
      .populate('studentIds', 'fullname studentCode');

    if (!test) {
      return error(res, 'Không tìm thấy bài test', 404);
    }

    const questions = await Question.find({ testId: test._id }).sort({ order: 1 });

    return success(res, { test, questions });
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.createTest = async (req, res) => {
  try {
    const {
      name,
      classId,
      academicYear,
      semester,
      duration,
      startTime,
      endTime,
      password,
      questions,
      studentIds,
    } = req.body;

    if (!name || !classId || !academicYear || !semester || !startTime || !endTime || !password) {
      return error(res, 'Vui lòng nhập đầy đủ thông tin bài test');
    }

    const test = await Test.create({
      name,
      classId,
      academicYear,
      semester: parseInt(semester, 10),
      duration: duration || 3600,
      startTime: new Date(startTime),
      endTime: new Date(endTime),
      password,
      studentIds: studentIds || [],
      createdBy: req.user._id,
    });

    if (questions && questions.length > 0) {
      const createdQuestions = [];
      for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        const question = await Question.create({
          testId: test._id,
          content: q.content,
          type: q.type || 'single_choice',
          options: q.options,
          correctAnswer: q.correctAnswer || '',
          order: q.order || i + 1,
        });
        createdQuestions.push(question._id);
      }
      test.questionIds = createdQuestions;
      await test.save();
    }

    return success(res, test, 'Tạo bài test thành công', 201);
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.updateTest = async (req, res) => {
  try {
    const test = await Test.findById(req.params.id);
    if (!test) {
      return error(res, 'Không tìm thấy bài test', 404);
    }

    const {
      name,
      classId,
      academicYear,
      semester,
      duration,
      startTime,
      endTime,
      password,
      questions,
      studentIds,
    } = req.body;

    if (name) test.name = name;
    if (classId) test.classId = classId;
    if (academicYear) test.academicYear = academicYear;
    if (semester) test.semester = parseInt(semester, 10);
    if (duration) test.duration = duration;
    if (startTime) test.startTime = new Date(startTime);
    if (endTime) test.endTime = new Date(endTime);
    if (password) test.password = password;
    if (studentIds) test.studentIds = studentIds;

    if (questions && questions.length > 0) {
      await Question.deleteMany({ testId: test._id });
      const createdQuestions = [];

      for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        const question = await Question.create({
          testId: test._id,
          content: q.content,
          type: q.type || 'single_choice',
          options: q.options,
          correctAnswer: q.correctAnswer || '',
          order: q.order || i + 1,
        });
        createdQuestions.push(question._id);
      }
      test.questionIds = createdQuestions;
    }

    await test.save();

    const updatedQuestions = await Question.find({ testId: test._id }).sort({ order: 1 });

    return success(res, { test, questions: updatedQuestions }, 'Cập nhật bài test thành công');
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.addStudentsToTest = async (req, res) => {
  try {
    const { studentIds } = req.body;
    const test = await Test.findById(req.params.id);

    if (!test) {
      return error(res, 'Không tìm thấy bài test', 404);
    }

    if (!studentIds || studentIds.length === 0) {
      return error(res, 'Vui lòng chọn sinh viên');
    }

    const existing = new Set(test.studentIds.map((id) => id.toString()));
    for (const id of studentIds) {
      existing.add(id.toString());
    }
    test.studentIds = Array.from(existing);
    await test.save();

    return success(res, test, 'Thêm sinh viên vào bài test thành công');
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.removeStudentsFromTest = async (req, res) => {
  try {
    const { studentIds } = req.body;
    const test = await Test.findById(req.params.id);

    if (!test) {
      return error(res, 'Không tìm thấy bài test', 404);
    }

    if (!studentIds || studentIds.length === 0) {
      return error(res, 'Vui lòng chọn sinh viên');
    }

    const removeSet = new Set(studentIds.map((id) => id.toString()));
    test.studentIds = test.studentIds.filter((id) => !removeSet.has(id.toString()));
    await test.save();

    await test.populate('studentIds', 'fullname studentCode');

    return success(res, test, 'Xóa sinh viên khỏi bài test thành công');
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.importQuestions = async (req, res) => {
  try {
    if (!req.file) {
      return error(res, 'Vui lòng upload file Excel');
    }

    const testId = req.params.id;
    const test = await Test.findById(testId);
    if (!test) {
      return error(res, 'Không tìm thấy bài test', 404);
    }

    const rows = parseExcelBuffer(req.file.buffer);
    const results = { total: 0, success: 0, failed: 0, errors: [] };
    const createdQuestions = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2;

      if (isEmptyRow(row)) continue;

      results.total++;

      const parsed = parseQuestionImportRow(row, i + 1);

      if (parsed.skip) continue;

      if (parsed.error) {
        results.failed++;
        results.errors.push({ row: rowNum, message: parsed.error });
        continue;
      }

      const { content, type, options, correctAnswer, order } = parsed.data;

      try {
        const question = await Question.create({
          testId,
          content,
          type,
          options,
          correctAnswer: correctAnswer || '',
          order,
        });
        createdQuestions.push(question._id);
        results.success++;
      } catch (e) {
        results.failed++;
        results.errors.push({ row: rowNum, message: e.message });
      }
    }

    if (results.total === 0) {
      return error(res, 'File Excel không có dữ liệu câu hỏi');
    }

    test.questionIds = [...test.questionIds, ...createdQuestions];
    await test.save();

    await Import.create({
      type: 'test_import',
      fileName: req.file.originalname,
      total: results.total,
      success: results.success,
      failed: results.failed,
      importErrors: results.errors,
      createdBy: req.user._id,
    });

    return success(res, results, `Import câu hỏi: ${results.success} thành công, ${results.failed} thất bại`);
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.importAnswers = async (req, res) => {
  try {
    if (!req.file) {
      return error(res, 'Vui lòng upload file Excel');
    }

    const testId = req.params.id;
    const test = await Test.findById(testId);
    if (!test) {
      return error(res, 'Không tìm thấy bài test', 404);
    }

    const rows = parseExcelBuffer(req.file.buffer);
    const results = { total: rows.length, success: 0, failed: 0, errors: [] };

    const questions = await Question.find({ testId }).sort({ order: 1 });

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2;

      const questionNum = parseInt(
        getRowValue(row, 'số câu hỏi', 'so cau hoi', 'câu hỏi', 'cau hoi', 'stt', 'order') || '0',
        10
      );
      const answer = getRowValue(row, 'đáp án', 'dap an', 'answer', 'correctanswer').toUpperCase();

      if (!questionNum || !answer) {
        results.failed++;
        results.errors.push({ row: rowNum, message: 'Thiếu số câu hỏi hoặc đáp án' });
        continue;
      }

      const question = questions.find((q) => q.order === questionNum);
      if (!question) {
        results.failed++;
        results.errors.push({ row: rowNum, message: `Không tìm thấy câu hỏi số ${questionNum}` });
        continue;
      }

      question.correctAnswer = answer;
      await question.save();
      results.success++;
    }

    await Import.create({
      type: 'answer_import',
      fileName: req.file.originalname,
      total: results.total,
      success: results.success,
      failed: results.failed,
      importErrors: results.errors,
      createdBy: req.user._id,
    });

    return success(res, results, `Import đáp án: ${results.success} thành công, ${results.failed} thất bại`);
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.getStudentTests = async (req, res) => {
  try {
    const studentId = req.user._id;
    const { academicYear, semester, classId } = req.query;
    const now = new Date();

    const filter = { studentIds: studentId };
    if (academicYear) filter.academicYear = academicYear;
    if (semester) filter.semester = parseInt(semester, 10);
    if (classId) filter.classId = classId;

    const tests = await Test.find(filter)
      .populate('classId', 'name')
      .sort({ startTime: -1 });

    const TestAttempt = require('../models/TestAttempt');
    const attempts = await TestAttempt.find({ studentId });
    const attemptMap = {};
    attempts.forEach((a) => {
      attemptMap[a.testId.toString()] = a;
    });

    const result = tests.map((test) => {
      const attempt = attemptMap[test._id.toString()];
      const isWithinWindow = now >= test.startTime && now <= test.endTime;
      const isExpired = attempt && (attempt.status === 'expired' || attempt.status === 'submitted' || now > attempt.expireAt);
      const canStart = isWithinWindow && !isExpired;

      return {
        _id: test._id,
        name: test.name,
        className: test.classId?.name || '',
        classId: test.classId?._id || null,
        academicYear: test.academicYear,
        semester: test.semester,
        duration: test.duration,
        testDate: test.startTime,
        startTime: test.startTime,
        endTime: test.endTime,
        canStart,
        attemptId: attempt?._id || null,
        attemptStatus: attempt?.status || null,
        score: attempt?.score ?? null,
        correctCount: attempt?.correctCount ?? null,
        totalQuestions: attempt?.totalQuestions ?? test.questionIds.length,
      };
    });

    return success(res, result);
  } catch (err) {
    return error(res, err.message, 500);
  }
};
