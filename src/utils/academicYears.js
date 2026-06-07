const getAcademicYears = (startYear = 2026, count = 10) => {
  const years = [];
  for (let i = 0; i < count; i++) {
    const y = startYear + i;
    years.push(`${y}-${y + 1}`);
  }
  return years;
};

module.exports = { getAcademicYears };
