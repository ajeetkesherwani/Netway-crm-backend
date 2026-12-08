const addMonthsToDate = (date, months) => {
  const result = new Date(date);
  if (Number.isNaN(result.getTime()) || !Number.isInteger(months) || months < 1) {
    throw new RangeError("A valid date and positive whole-month duration are required");
  }

  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  const lastDayOfMonth = new Date(
    result.getFullYear(),
    result.getMonth() + 1,
    0
  ).getDate();
  result.setDate(Math.min(day, lastDayOfMonth));

  return result;
};

module.exports = addMonthsToDate;
