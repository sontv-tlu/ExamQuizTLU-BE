const nodemailer = require('nodemailer');
const { smtp } = require('../config/env');

let transporter = null;

const getTransporter = () => {
  if (!transporter && smtp.host && smtp.user) {
    transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      auth: {
        user: smtp.user,
        pass: smtp.pass,
      },
    });
  }
  return transporter;
};

const sendEmail = async ({ to, subject, html }) => {
  const transport = getTransporter();
  if (!transport) {
    console.warn('SMTP not configured. Email not sent to:', to);
    console.warn('Subject:', subject);
    return { success: false, message: 'SMTP chưa được cấu hình' };
  }

  try {
    await transport.sendMail({
      from: smtp.from,
      to,
      subject,
      html,
    });
    return { success: true };
  } catch (err) {
    console.error('Email send error:', err.message);
    return { success: false, message: err.message };
  }
};

const sendLecturerCredentials = async (email, fullname, password) => {
  return sendEmail({
    to: email,
    subject: 'Tài khoản giảng viên - ExamQuiz TLU',
    html: `
      <h2>Xin chào ${fullname || 'Giảng viên'},</h2>
      <p>Tài khoản giảng viên của bạn đã được tạo thành công.</p>
      <p><strong>Email đăng nhập:</strong> ${email}</p>
      <p><strong>Mật khẩu:</strong> ${password}</p>
      <p>Vui lòng đổi mật khẩu sau khi đăng nhập lần đầu.</p>
      <br>
      <p>Trân trọng,<br>ExamQuiz TLU</p>
    `,
  });
};

const sendPasswordReset = async (email, fullname, password) => {
  return sendEmail({
    to: email,
    subject: 'Mật khẩu mới - ExamQuiz TLU',
    html: `
      <h2>Xin chào ${fullname || 'Giảng viên'},</h2>
      <p>Mật khẩu của bạn đã được reset.</p>
      <p><strong>Mật khẩu mới:</strong> ${password}</p>
      <p>Vui lòng đổi mật khẩu sau khi đăng nhập.</p>
      <br>
      <p>Trân trọng,<br>ExamQuiz TLU</p>
    `,
  });
};

module.exports = { sendEmail, sendLecturerCredentials, sendPasswordReset };
