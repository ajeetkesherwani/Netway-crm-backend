const User = require("../../../models/user");
const Invoice = require("../../../models/invoice");
const catchAsync = require("../../../utils/catchAsync");
const { successResponse } = require("../../../utils/responseHandler");

const getMonthlyCounts = async (Model, match, yearStart, yearEnd) => {
  const groupedCounts = await Model.aggregate([
    {
      $match: {
        ...match,
        createdAt: { $gte: yearStart, $lt: yearEnd },
      },
    },
    {
      $group: {
        _id: {
          $month: {
            date: "$createdAt",
            timezone: "Asia/Kolkata",
          },
        },
        count: { $sum: 1 },
      },
    },
  ]);
  const counts = Array(12).fill(0);
  for (const result of groupedCounts) {
    if (result._id >= 1 && result._id <= 12) {
      counts[result._id - 1] = result.count;
    }
  }
  return counts;
};

exports.getMonthlyDashboardStatistics = catchAsync(async (req, res) => {
  const year = new Date().getFullYear();
  const yearStart = new Date(`${year}-01-01T00:00:00+05:30`);
  const yearEnd = new Date(`${year + 1}-01-01T00:00:00+05:30`);
  const userMatch = {};
  const { role, _id } = req.user;

  if (role === "Reseller") {
    userMatch["generalInformation.createdFor.id"] = _id;
    userMatch["generalInformation.createdFor.type"] = "Retailer";
  } else if (role === "Lco") {
    userMatch["generalInformation.createdFor.id"] = _id;
    userMatch["generalInformation.createdFor.type"] = "Lco";
  }

  const [userIds, registrations] = await Promise.all([
    ["Reseller", "Lco"].includes(role)
      ? User.distinct("_id", userMatch)
      : Promise.resolve(null),
    getMonthlyCounts(User, userMatch, yearStart, yearEnd),
  ]);
  const invoiceMatch = userIds ? { userId: { $in: userIds } } : {};
  const invoices = await getMonthlyCounts(
    Invoice,
    invoiceMatch,
    yearStart,
    yearEnd
  );

  return successResponse(res, "Monthly dashboard statistics fetched successfully", {
    year,
    registrations,
    invoices,
  });
});
