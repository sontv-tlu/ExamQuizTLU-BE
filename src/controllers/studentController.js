const User = require('../models/User');
const Class = require('../models/Class');
const Test = require('../models/Test');
const TestAttempt = require('../models/TestAttempt');
const Import = require('../models/Import');
const { defaultStudentPassword } = require('../config/env');
const { parseExcelBuffer, getRowValue } = require('../services/excelService');
const { success, error } = require('../utils/response');

exports.getStudents = async (req, res) => {
  try {
    const { search, classId } = req.query;
    const filter = { role: 'student' };

    if (classId) {
      filter.classId = classId;
    }

    if (search) {
      filter.$or = [
        { studentCode: { $regex: search, $options: 'i' } },
        { username: { $regex: search, $options: 'i' } },
        { fullname: { $regex: search, $options: 'i' } },
      ];
    }

    const students = await User.find(filter)
      .select('-password')
      .populate('classId', 'name academicYear semester')
      .sort({ createdAt: -1 });

    return success(res, students);
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.createStudent = async (req, res) => {
  try {
    const { studentCode, fullname, classId, password } = req.body;

    if (!studentCode || !fullname) {
      return error(res, 'Vui lòng nhập mã sinh viên và họ tên');
    }

    const existing = await User.findOne({
      $or: [{ username: studentCode.trim() }, { studentCode: studentCode.trim() }],
    });

    if (existing) {
      return error(res, 'Mã sinh viên bị trùng');
    }

    const student = await User.create({
      username: studentCode.trim(),
      studentCode: studentCode.trim(),
      fullname: fullname.trim(),
      password: password || defaultStudentPassword,
      role: 'student',
      classId: classId || undefined,
    });

    if (classId) {
      await Class.findByIdAndUpdate(classId, {
        $addToSet: { studentIds: student._id },
      });
    }

    return success(res, student, 'Tạo tài khoản sinh viên thành công', 201);
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.toggleStudentActive = async (req, res) => {
  try {
    const student = await User.findOne({ _id: req.params.id, role: 'student' });
    if (!student) {
      return error(res, 'Không tìm thấy sinh viên', 404);
    }

    student.isActive = !student.isActive;
    await student.save();

    return success(res, student, student.isActive ? 'Kích hoạt tài khoản thành công' : 'Vô hiệu hóa tài khoản thành công');
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.importStudents = async (req, res) => {
  try {
    if (!req.file) {
      return error(res, 'Vui lòng upload file Excel');
    }

    const rows = parseExcelBuffer(req.file.buffer);
    const results = { total: rows.length, success: 0, failed: 0, errors: [] };

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2;

      const studentCode = getRowValue(row, 'mã sinh viên', 'ma sinh vien', 'studentcode', 'masinhvien');
      const fullname = getRowValue(row, 'họ tên', 'ho ten', 'fullname', 'hoten');
      const className = getRowValue(row, 'lớp', 'lop', 'class');
      const password = getRowValue(row, 'password', 'mật khẩu', 'mat khau') || defaultStudentPassword;

      if (!studentCode || !fullname) {
        results.failed++;
        results.errors.push({ row: rowNum, message: 'Thiếu mã sinh viên hoặc họ tên' });
        continue;
      }

      const existing = await User.findOne({
        $or: [{ username: studentCode }, { studentCode }],
      });

      if (existing) {
        results.failed++;
        results.errors.push({ row: rowNum, message: `Mã sinh viên ${studentCode} bị trùng` });
        continue;
      }

      let classId = null;
      if (className) {
        const cls = await Class.findOne({ name: className });
        if (cls) classId = cls._id;
      }

      try {
        const student = await User.create({
          username: studentCode,
          studentCode,
          fullname,
          password,
          role: 'student',
          classId: classId || undefined,
        });

        if (classId) {
          await Class.findByIdAndUpdate(classId, {
            $addToSet: { studentIds: student._id },
          });
        }

        results.success++;
      } catch (e) {
        results.failed++;
        results.errors.push({ row: rowNum, message: e.message });
      }
    }

    await Import.create({
      type: 'student_import',
      fileName: req.file.originalname,
      total: results.total,
      success: results.success,
      failed: results.failed,
      importErrors: results.errors,
      createdBy: req.user._id,
    });

    return success(res, results, `Import hoàn tất: ${results.success} thành công, ${results.failed} thất bại`);
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.bulkToggleActive = async (req, res) => {
  try {
    const { studentIds, isActive } = req.body;

    if (!studentIds || studentIds.length === 0) {
      return error(res, 'Vui lòng chọn sinh viên');
    }

    if (typeof isActive !== 'boolean') {
      return error(res, 'Trạng thái không hợp lệ');
    }

    await User.updateMany(
      { _id: { $in: studentIds }, role: 'student' },
      { isActive }
    );

    return success(res, null, isActive ? 'Kích hoạt tài khoản thành công' : 'Vô hiệu hóa tài khoản thành công');
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.deleteStudent = async (req, res) => {
  try {
    const student = await User.findOne({ _id: req.params.id, role: 'student' });
    if (!student) {
      return error(res, 'Không tìm thấy sinh viên', 404);
    }

    if (student.classId) {
      await Class.findByIdAndUpdate(student.classId, {
        $pull: { studentIds: student._id },
      });
    }

    await Test.updateMany(
      { studentIds: student._id },
      { $pull: { studentIds: student._id } }
    );

    await TestAttempt.deleteMany({ studentId: student._id });
    await User.findByIdAndDelete(student._id);

    return success(res, null, 'Xóa tài khoản sinh viên thành công');
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.getStudentsByClass = async (req, res) => {
  try {
    const { classId } = req.params;
    const students = await User.find({ role: 'student', classId })
      .select('-password')
      .sort({ fullname: 1 });
    return success(res, students);
  } catch (err) {
    return error(res, err.message, 500);
  }
};
