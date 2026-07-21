const mongoose = require('mongoose');
const { mongodbUri } = require('./env');

const connectDB = async () => {
  if (!mongodbUri) {
    console.error('MongoDB connection error: MONGODB_URI is missing in .env');
    process.exit(1);
  }

  try {
    await mongoose.connect(mongodbUri);
    console.log('MongoDB Atlas connected successfully');
  } catch (error) {
    console.error('MongoDB connection error:', error.message);
    if (error.message.includes('ENOTFOUND') || error.message.includes('querySrv')) {
      console.error('→ Hostname cluster Atlas không resolve được (NXDOMAIN).');
      console.error('→ Vào MongoDB Atlas → Database → Connect, copy lại connection string mới vào .env');
      console.error('→ Đồng thời kiểm tra Network Access (IP whitelist) và DNS/mạng máy bạn.');
    }
    process.exit(1);
  }
};

module.exports = connectDB;
