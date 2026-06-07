const Test = require('../models/Test');
const Question = require('../models/Question');
const TestAttempt = require('../models/TestAttempt');
const { success, error } = require('../utils/response');

const calculateScore = (questions, answers) => {
  let correctCount = 0;
  const answerMap = {};
  answers.forEach((a) => {
    answerMap[a.questionId.toString()] = a.selected;
  });

  questions.forEach((q) => {
    const selected = answerMap[q._id.toString()];
    if (selected && selected.toUpperCase() === q.correctAnswer.toUpperCase()) {
      correctCount++;
    }
  });

  const totalQuestions = questions.length;
  const score = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 10 * 100) / 100 : 0;

  return { correctCount, totalQuestions, score };
};

const checkAndExpireAttempt = async (attempt) => {
  const now = new Date();
  if (attempt.status === 'in_progress' && now > attempt.expireAt) {
    const questions = await Question.find({ testId: attempt.testId });
    const { correctCount, totalQuestions, score } = calculateScore(questions, attempt.answers);

    attempt.status = 'expired';
    attempt.correctCount = correctCount;
    attempt.totalQuestions = totalQuestions;
    attempt.score = score;
    attempt.submittedAt = now;
    await attempt.save();
  }
  return attempt;
};

exports.startTest = async (req, res) => {
  try {
    const { testId } = req.params;
    const { password } = req.body;
    const studentId = req.user._id;
    const now = new Date();

    const test = await Test.findById(testId);
    if (!test) {
      return error(res, 'Không tìm thấy bài test', 404);
    }

    if (!test.studentIds.map((id) => id.toString()).includes(studentId.toString())) {
      return error(res, 'Bạn không được phép làm bài test này', 403);
    }

    if (now < test.startTime) {
      return error(res, 'Bài test chưa mở. Vui lòng quay lại sau.');
    }

    if (now > test.endTime) {
      return error(res, 'Bài test đã hết hạn làm bài');
    }

    if (test.password !== password) {
      return error(res, 'Mật khẩu bài test không đúng');
    }

    let attempt = await TestAttempt.findOne({ testId, studentId });

    if (attempt) {
      attempt = await checkAndExpireAttempt(attempt);

      if (attempt.status === 'submitted' || attempt.status === 'expired') {
        return error(res, 'Bạn đã hoàn thành hoặc hết thời gian làm bài');
      }

      attempt.lastAccessAt = now;
      await attempt.save();
    } else {
      const expireAt = new Date(now.getTime() + test.duration * 1000);
      attempt = await TestAttempt.create({
        testId,
        studentId,
        startAt: now,
        expireAt,
        answers: [],
        totalQuestions: test.questionIds.length,
        status: 'in_progress',
        lastAccessAt: now,
      });
    }

    const questions = await Question.find({ testId })
      .select('-correctAnswer')
      .sort({ order: 1 });

    const remainingSeconds = Math.max(0, Math.floor((attempt.expireAt - now) / 1000));

    return success(res, {
      attempt,
      questions,
      remainingSeconds,
      test: {
        _id: test._id,
        name: test.name,
        duration: test.duration,
      },
    }, attempt.answers.length > 0 ? 'Tiếp tục làm bài' : 'Bắt đầu làm bài thành công');
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.getAttempt = async (req, res) => {
  try {
    let attempt = await TestAttempt.findById(req.params.id);
    if (!attempt) {
      return error(res, 'Không tìm thấy phiên làm bài', 404);
    }

    if (attempt.studentId.toString() !== req.user._id.toString()) {
      return error(res, 'Không có quyền truy cập', 403);
    }

    attempt = await checkAndExpireAttempt(attempt);

    if (attempt.status !== 'in_progress') {
      return success(res, { attempt, finished: true });
    }

    const questions = await Question.find({ testId: attempt.testId })
      .select('-correctAnswer')
      .sort({ order: 1 });

    const now = new Date();
    const remainingSeconds = Math.max(0, Math.floor((attempt.expireAt - now) / 1000));

    return success(res, { attempt, questions, remainingSeconds, finished: false });
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.saveAnswers = async (req, res) => {
  try {
    const { answers } = req.body;
    let attempt = await TestAttempt.findById(req.params.id);

    if (!attempt) {
      return error(res, 'Không tìm thấy phiên làm bài', 404);
    }

    if (attempt.studentId.toString() !== req.user._id.toString()) {
      return error(res, 'Không có quyền truy cập', 403);
    }

    attempt = await checkAndExpireAttempt(attempt);

    if (attempt.status !== 'in_progress') {
      return error(res, 'Phiên làm bài đã kết thúc');
    }

    const now = new Date();
    if (now > attempt.expireAt) {
      return error(res, 'Đã hết thời gian làm bài');
    }

    if (answers && Array.isArray(answers)) {
      const answerMap = {};
      attempt.answers.forEach((a) => {
        answerMap[a.questionId.toString()] = a;
      });

      answers.forEach((a) => {
        answerMap[a.questionId] = { questionId: a.questionId, selected: a.selected };
      });

      attempt.answers = Object.values(answerMap);
    }

    attempt.lastAccessAt = now;
    await attempt.save();

    const remainingSeconds = Math.max(0, Math.floor((attempt.expireAt - now) / 1000));

    return success(res, { attempt, remainingSeconds }, 'Lưu câu trả lời thành công');
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.submitTest = async (req, res) => {
  try {
    let attempt = await TestAttempt.findById(req.params.id);

    if (!attempt) {
      return error(res, 'Không tìm thấy phiên làm bài', 404);
    }

    if (attempt.studentId.toString() !== req.user._id.toString()) {
      return error(res, 'Không có quyền truy cập', 403);
    }

    if (attempt.status === 'submitted') {
      return success(res, attempt, 'Bài test đã được nộp trước đó');
    }

    const questions = await Question.find({ testId: attempt.testId });
    const { correctCount, totalQuestions, score } = calculateScore(questions, attempt.answers);

    attempt.status = 'submitted';
    attempt.correctCount = correctCount;
    attempt.totalQuestions = totalQuestions;
    attempt.score = score;
    attempt.submittedAt = new Date();
    attempt.lastAccessAt = new Date();
    await attempt.save();

    return success(res, {
      correctCount,
      totalQuestions,
      score,
      status: 'submitted',
    }, 'Nộp bài thành công');
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.getResult = async (req, res) => {
  try {
    const { testId } = req.params;
    const studentId = req.user._id;

    let attempt = await TestAttempt.findOne({ testId, studentId });
    if (!attempt) {
      return error(res, 'Bạn chưa làm bài test này', 404);
    }

    attempt = await checkAndExpireAttempt(attempt);

    const test = await Test.findById(testId).select('name questionIds');

    return success(res, {
      testName: test?.name,
      correctCount: attempt.correctCount,
      totalQuestions: attempt.totalQuestions,
      score: attempt.score,
      status: attempt.status,
    });
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.reportScreenshot = async (req, res) => {
  try {
    const attempt = await TestAttempt.findById(req.params.id);

    if (!attempt) {
      return error(res, 'Không tìm thấy phiên làm bài', 404);
    }

    if (attempt.studentId.toString() !== req.user._id.toString()) {
      return error(res, 'Không có quyền truy cập', 403);
    }

    if (attempt.status !== 'in_progress') {
      return error(res, 'Phiên làm bài đã kết thúc');
    }

    attempt.screenshotCount = (attempt.screenshotCount || 0) + 1;
    attempt.lastAccessAt = new Date();
    await attempt.save();

    return success(res, { screenshotCount: attempt.screenshotCount }, 'Đã ghi nhận');
  } catch (err) {
    return error(res, err.message, 500);
  }
};
