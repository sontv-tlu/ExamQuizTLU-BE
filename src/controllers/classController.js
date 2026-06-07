const User = require('../models/User');
const Class = require('../models/Class');
const Import = require('../models/Import');
const { defaultStudentPassword } = require('../config/env');
const { parseExcelBuffer, getRowValue } = require('../services/excelService');
const { success, error } = require('../utils/response');

exports.getClasses = async (req, res) => {
  try {
    const { academicYear, semester } = req.query;
    const filter = {};

    if (academicYear) filter.academicYear = academicYear;
    if (semester) filter.semester = parseInt(semester, 10);

    const classes = await Class.find(filter)
      .populate('createdBy', 'fullname email')
      .sort({ createdAt: -1 });

    const result = classes.map((cls, index) => ({
      _id: cls._id,
      stt: index + 1,
      name: cls.name,
      academicYear: cls.academicYear,
      semester: cls.semester,
      studentCount: cls.studentIds.length,
      createdBy: cls.createdBy,
      createdAt: cls.createdAt,
      updatedAt: cls.updatedAt,
    }));

    return success(res, result);
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.getClassById = async (req, res) => {
  try {
    const cls = await Class.findById(req.params.id).populate('createdBy', 'fullname email');
    if (!cls) {
      return error(res, 'Không tìm thấy lớp', 404);
    }

    const students = await User.find({ _id: { $in: cls.studentIds }, role: 'student' })
      .select('fullname studentCode username')
      .sort({ fullname: 1 });

    return success(res, {
      class: {
        _id: cls._id,
        name: cls.name,
        academicYear: cls.academicYear,
        semester: cls.semester,
        studentCount: cls.studentIds.length,
        createdBy: cls.createdBy,
      },
      students: students.map((s, i) => ({
        stt: i + 1,
        _id: s._id,
        fullname: s.fullname,
        studentCode: s.studentCode,
      })),
    });
  } catch (err) {
    return error(res, err.message, 500);
  }
};

const findOrCreateStudent = async (studentCode, fullname) => {
  let student = await User.findOne({ studentCode: studentCode.trim() });

  if (!student) {
    student = await User.create({
      username: studentCode.trim(),
      studentCode: studentCode.trim(),
      fullname: fullname.trim(),
      password: defaultStudentPassword,
      role: 'student',
    });
  }

  return student;
};

exports.createClass = async (req, res) => {
  try {
    const { name, academicYear, semester, students } = req.body;

    if (!name || !academicYear || !semester) {
      return error(res, 'Vui lòng nhập đầy đủ thông tin lớp');
    }

    const existing = await Class.findOne({ name, academicYear, semester });
    if (existing) {
      return error(res, 'Lớp đã tồn tại trong học kỳ này');
    }

    const studentIds = [];

    if (students && students.length > 0) {
      for (const s of students) {
        const student = await findOrCreateStudent(s.studentCode, s.fullname);
        studentIds.push(student._id);
        await User.findByIdAndUpdate(student._id, { classId: null });
      }
    }

    const uniqueIds = [...new Set(studentIds.map((id) => id.toString()))];

    const cls = await Class.create({
      name,
      academicYear,
      semester: parseInt(semester, 10),
      studentIds: uniqueIds,
      createdBy: req.user._id,
    });

    for (const id of uniqueIds) {
      await User.findByIdAndUpdate(id, { classId: cls._id });
    }

    return success(res, cls, 'Tạo lớp thành công', 201);
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.updateClass = async (req, res) => {
  try {
    const { name, academicYear, semester, students } = req.body;
    const cls = await Class.findById(req.params.id);

    if (!cls) {
      return error(res, 'Không tìm thấy lớp', 404);
    }

    if (name) cls.name = name;
    if (academicYear) cls.academicYear = academicYear;
    if (semester) cls.semester = parseInt(semester, 10);

    if (students !== undefined) {
      const oldStudentIds = cls.studentIds.map((id) => id.toString());
      const newStudentIds = [];

      for (const s of students) {
        const student = await findOrCreateStudent(s.studentCode, s.fullname);
        newStudentIds.push(student._id.toString());
      }

      const removedIds = oldStudentIds.filter((id) => !newStudentIds.includes(id));
      for (const id of removedIds) {
        await User.findByIdAndUpdate(id, { $unset: { classId: 1 } });
      }

      for (const id of newStudentIds) {
        await User.findByIdAndUpdate(id, { classId: cls._id });
      }

      cls.studentIds = newStudentIds;
    }

    await cls.save();

    return success(res, cls, 'Cập nhật lớp thành công');
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.importClassStudents = async (req, res) => {
  try {
    if (!req.file) {
      return error(res, 'Vui lòng upload file Excel');
    }

    const rows = parseExcelBuffer(req.file.buffer);
    const students = [];
    const errors = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2;

      const studentCode = getRowValue(row, 'mã sinh viên', 'ma sinh vien', 'masinhvien');
      const fullname = getRowValue(row, 'họ và tên', 'ho va ten', 'họ tên', 'ho ten', 'fullname');

      if (!studentCode || !fullname) {
        errors.push({ row: rowNum, message: 'Thiếu mã sinh viên hoặc họ tên' });
        continue;
      }

      students.push({ studentCode, fullname });
    }

    return success(res, { students, errors }, 'Đọc file thành công');
  } catch (err) {
    return error(res, err.message, 500);
  }
};
