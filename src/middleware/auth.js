const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { jwtSecret } = require('../config/env');
const { error } = require('../utils/response');

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return error(res, 'Unauthorized - No token provided', 401);
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, jwtSecret);
    const user = await User.findById(decoded.id);

    if (!user) {
      return error(res, 'Unauthorized - User not found', 401);
    }

    if (!user.isActive) {
      return error(res, 'Tài khoản đã bị vô hiệu hóa', 403);
    }

    req.user = user;
    next();
  } catch (err) {
    return error(res, 'Unauthorized - Invalid token', 401);
  }
};

const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return error(res, 'Forbidden - Insufficient permissions', 403);
    }
    next();
  };
};

module.exports = { authenticate, authorize };
