const AppError = require("./AppError");
const addMonthsToDate = require("./addMonthsToDate");

const calculatePlanExpiry = (startDate, duration, validity = {}) => {
  const expiryDate = new Date(startDate);
  if (Number.isNaN(expiryDate.getTime())) {
    throw new AppError("Invalid plan start date", 400);
  }

  const durationMonths = Number(duration);
  if (Number.isInteger(durationMonths) && durationMonths > 0) {
    return addMonthsToDate(expiryDate, durationMonths);
  }

  const number = Number(validity.number);
  const unit = String(validity.unit || "").toLowerCase();
  if (!Number.isInteger(number) || number <= 0) {
    throw new AppError("Package duration is not configured correctly", 400);
  }

  switch (unit) {
    case "day":
    case "days":
      expiryDate.setDate(expiryDate.getDate() + number);
      break;
    case "week":
    case "weeks":
      expiryDate.setDate(expiryDate.getDate() + number * 7);
      break;
    case "month":
    case "months":
      return addMonthsToDate(expiryDate, number);
    case "year":
    case "years":
      return addMonthsToDate(expiryDate, number * 12);
    default:
      throw new AppError("Package validity unit is not supported", 400);
  }

  return expiryDate;
};

module.exports = calculatePlanExpiry;
