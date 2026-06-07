const XLSX = require('xlsx');

const parseExcelBuffer = (buffer) => {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  return XLSX.utils.sheet_to_json(sheet, { defval: '' });
};

const createExcelBuffer = (data, sheetName = 'Sheet1') => {
  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
};

const normalizeKey = (key) =>
  String(key)
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, '')
    .trim();

const getRowValue = (row, ...possibleKeys) => {
  const normalizedRow = {};
  for (const [k, v] of Object.entries(row)) {
    if (v === undefined || v === null) continue;
    normalizedRow[normalizeKey(k)] = v;
  }
  for (const key of possibleKeys) {
    const val = normalizedRow[normalizeKey(key)];
    if (val !== undefined && val !== '') {
      return typeof val === 'string' ? val : String(val);
    }
  }
  return '';
};

const parseOptionsFromAnswerCell = (answerText) => {
  if (!answerText) return [];
  const text = String(answerText)
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u000b/g, '\n');

  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const options = [];
  for (const line of lines) {
    const match = line.match(/^([A-Da-d])[\.\)\:\-]?\s*(.+)$/);
    if (match) {
      options.push({ key: match[1].toUpperCase(), text: match[2].trim() });
      continue;
    }
    const shortMatch = line.match(/^([A-Da-d])$/);
    if (shortMatch) {
      options.push({ key: shortMatch[1].toUpperCase(), text: '' });
    }
  }
  return options;
};

const parseQuestionType = (typeRaw) => {
  const normalized = String(typeRaw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');

  if (
    normalized.includes('yes') ||
    normalized.includes('no') ||
    /2\s*dap/.test(normalized) ||
    normalized.includes('2 dap an') ||
    normalized === '2'
  ) {
    return 'yes_no';
  }
  return 'single_choice';
};

module.exports = {
  parseExcelBuffer,
  createExcelBuffer,
  getRowValue,
  parseOptionsFromAnswerCell,
  parseQuestionType,
};
