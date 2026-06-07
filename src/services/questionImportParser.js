const { getRowValue, parseOptionsFromAnswerCell, parseQuestionType } = require('./excelService');

const normalizeCorrectAnswer = (value) => {
  if (!value) return '';
  const trimmed = String(value).trim();
  const match = trimmed.match(/^([A-Da-d])/);
  if (match) return match[1].toUpperCase();
  return trimmed.toUpperCase();
};

const isEmptyRow = (row) => {
  const values = Object.values(row).map((v) => String(v ?? '').trim());
  return values.every((v) => v === '');
};

const parseQuestionImportRow = (row, fallbackOrder) => {
  const orderRaw = getRowValue(row, 'stt', 'số thứ tự', 'so thu tu', 'order');
  const order = parseInt(orderRaw || String(fallbackOrder), 10);
  const content = getRowValue(row, 'câu hỏi', 'cau hoi', 'content', 'question', 'nội dung', 'noi dung');
  const typeRaw = getRowValue(row, 'loại', 'loai', 'type');
  const answerCell = getRowValue(row, 'đáp án', 'dap an', 'answers', 'options');
  const correctAnswer = normalizeCorrectAnswer(
    getRowValue(row, 'đáp án đúng', 'dap an dung', 'đáp án đúng', 'correct', 'correctanswer', 'dapandung')
  );

  if (!content && !orderRaw) {
    return { skip: true };
  }

  if (!content) {
    return { error: 'Thiếu nội dung câu hỏi' };
  }

  const type = parseQuestionType(typeRaw);
  let options = parseOptionsFromAnswerCell(answerCell);

  if (options.length === 0) {
    if (type === 'yes_no') {
      options = [
        { key: 'A', text: 'Yes' },
        { key: 'B', text: 'No' },
      ];
    } else {
      return { error: 'Không đọc được đáp án. Định dạng: A. nội dung (mỗi đáp án một dòng trong ô)' };
    }
  }

  if (type === 'yes_no' && options.length > 2) {
    options = options.slice(0, 2);
  }

  if (type === 'single_choice' && options.length < 2) {
    return { error: 'Câu hỏi 4 đáp án cần ít nhất 2 lựa chọn' };
  }

  if (correctAnswer && !options.some((o) => o.key === correctAnswer)) {
    return { error: `Đáp án đúng "${correctAnswer}" không khớp với các lựa chọn` };
  }

  return {
    skip: false,
    data: {
      content,
      type,
      options,
      correctAnswer,
      order: Number.isNaN(order) ? fallbackOrder : order,
    },
  };
};

module.exports = {
  normalizeCorrectAnswer,
  isEmptyRow,
  parseQuestionImportRow,
};
