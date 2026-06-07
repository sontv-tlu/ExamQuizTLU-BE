const User = require('../models/User');
const { generateRandomPassword } = require('../utils/generatePassword');
const { sendLecturerCredentials, sendPasswordReset } = require('../services/emailService');
const { success, error } = require('../utils/response');

exports.getLecturers = async (req, res) => {
  try {
    const lecturers = await User.find({ role: 'lecturer' })
      .select('-password')
      .sort({ createdAt: -1 });
    return success(res, lecturers);
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.createLecturer = async (req, res) => {
  try {
    const { email, fullname } = req.body;

    if (!email) {
      return error(res, 'Vui lòng nhập email');
    }

    const existing = await User.findOne({ username: email.trim().toLowerCase() });
    if (existing) {
      return error(res, 'Email đã tồn tại trong hệ thống');
    }

    const password = generateRandomPassword(10);

    const lecturer = await User.create({
      username: email.trim().toLowerCase(),
      email: email.trim().toLowerCase(),
      fullname: fullname || '',
      password,
      role: 'lecturer',
    });

    await sendLecturerCredentials(lecturer.email, lecturer.fullname, password);

    return success(res, lecturer, 'Tạo tài khoản giảng viên thành công', 201);
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.toggleLecturerActive = async (req, res) => {
  try {
    const lecturer = await User.findOne({ _id: req.params.id, role: 'lecturer' });
    if (!lecturer) {
      return error(res, 'Không tìm thấy giảng viên', 404);
    }

    lecturer.isActive = !lecturer.isActive;
    await lecturer.save();

    return success(res, lecturer, lecturer.isActive ? 'Kích hoạt tài khoản thành công' : 'Vô hiệu hóa tài khoản thành công');
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.resetLecturerPassword = async (req, res) => {
  try {
    const lecturer = await User.findOne({ _id: req.params.id, role: 'lecturer' });
    if (!lecturer) {
      return error(res, 'Không tìm thấy giảng viên', 404);
    }

    const newPassword = generateRandomPassword(10);
    lecturer.password = newPassword;
    await lecturer.save();

    await sendPasswordReset(lecturer.email, lecturer.fullname, newPassword);

    return success(res, null, 'Reset mật khẩu thành công. Mật khẩu mới đã được gửi qua email.');
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.updateLecturer = async (req, res) => {
  try {
    const lecturer = await User.findOne({ _id: req.params.id, role: 'lecturer' });
    if (!lecturer) {
      return error(res, 'Không tìm thấy giảng viên', 404);
    }

    const { email, fullname } = req.body;

    if (email && email.trim().toLowerCase() !== lecturer.email) {
      const existing = await User.findOne({
        username: email.trim().toLowerCase(),
        _id: { $ne: lecturer._id },
      });
      if (existing) {
        return error(res, 'Email đã tồn tại trong hệ thống');
      }
      lecturer.username = email.trim().toLowerCase();
      lecturer.email = email.trim().toLowerCase();
    }

    if (fullname !== undefined) {
      lecturer.fullname = fullname.trim();
    }

    await lecturer.save();

    return success(res, lecturer, 'Cập nhật tài khoản giảng viên thành công');
  } catch (err) {
    return error(res, err.message, 500);
  }
};
