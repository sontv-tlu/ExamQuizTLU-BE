require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');
const { mongodbUri } = require('./config/env');

const seed = async () => {
  try {
    if (!mongodbUri) {
      console.error('Lỗi: Chưa cấu hình MONGODB_URI trong file .env');
      console.error('');
      console.error('Các bước khắc phục:');
      console.error('  1. cd backend');
      console.error('  2. cp .env.example .env');
      console.error('  3. Mở file .env và điền MONGODB_URI từ MongoDB Atlas');
      console.error('     Ví dụ: mongodb+srv://user:pass@cluster.mongodb.net/examquiz');
      process.exit(1);
    }

    await mongoose.connect(mongodbUri);
    console.log('Connected to MongoDB');

    const existingAdmin = await User.findOne({ role: 'admin' });
    if (existingAdmin) {
      console.log('Admin already exists:', existingAdmin.username);
      process.exit(0);
    }

    const admin = await User.create({
      username: 'admin',
      password: 'admin123',
      role: 'admin',
      fullname: 'Administrator',
      isActive: true,
    });

    console.log('Admin created successfully:');
    console.log('  Username: admin');
    console.log('  Password: admin123');

    const existingLecturer = await User.findOne({ role: 'lecturer' });
    if (!existingLecturer) {
      const lecturer = await User.create({
        username: 'gv@tlu.edu.vn',
        email: 'gv@tlu.edu.vn',
        password: '123456',
        role: 'lecturer',
        fullname: 'Giảng viên Demo',
        isActive: true,
      });
      console.log('Lecturer demo created:');
      console.log('  Email: gv@tlu.edu.vn');
      console.log('  Password: 123456');
    }

    process.exit(0);
  } catch (error) {
    console.error('Seed error:', error.message);
    process.exit(1);
  }
};

seed();
