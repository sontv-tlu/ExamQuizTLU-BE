const mongoose = require('mongoose');

const importSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['student_import', 'class_import', 'test_import', 'answer_import'],
      required: true,
    },
    fileName: String,
    total: { type: Number, default: 0 },
    success: { type: Number, default: 0 },
    failed: { type: Number, default: 0 },
    importErrors: [
      {
        row: Number,
        message: String,
      },
    ],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Import', importSchema);
