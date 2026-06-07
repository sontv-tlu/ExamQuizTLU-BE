const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { jwtSecret, jwtExpiresIn } = require('../config/env');
const { success, error } = require('../utils/response');

const generateToken = (userId) => {
  return jwt.sign({ id: userId }, jwtSecret, { expiresIn: jwtExpiresIn });
};

exports.login = async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return error(res, 'Vui lòng nhập tên đăng nhập và mật khẩu');
    }

    const user = await User.findOne({ username: username.trim() });
    if (!user) {
      return error(res, 'Tên đăng nhập hoặc mật khẩu không đúng', 401);
    }

    if (!user.isActive) {
      return error(res, 'Tài khoản đã bị vô hiệu hóa', 403);
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return error(res, 'Tên đăng nhập hoặc mật khẩu không đúng', 401);
    }

    const token = generateToken(user._id);

    return success(res, { token, user }, 'Đăng nhập thành công');
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate('classId', 'name academicYear semester');
    return success(res, user);
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return error(res, 'Vui lòng nhập đầy đủ mật khẩu');
    }

    if (newPassword.length < 6) {
      return error(res, 'Mật khẩu mới phải có ít nhất 6 ký tự');
    }

    const user = await User.findById(req.user._id);
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return error(res, 'Mật khẩu hiện tại không đúng');
    }

    user.password = newPassword;
    await user.save();

    return success(res, null, 'Đổi mật khẩu thành công');
  } catch (err) {
    return error(res, err.message, 500);
  }
};

exports.logout = async (req, res) => {
  return success(res, null, 'Đăng xuất thành công');
};
