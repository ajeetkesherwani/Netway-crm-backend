const User = require("../../../models/user");
const Invoice = require("../../../models/invoice");
const Payment = require("../../../models/payment");
const PlanPayment = require("../../../models/planPayment");
const Ticket = require("../../../models/ticket");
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

const getMonthlyAmounts = async (
  Model,
  match,
  dateExpression,
  amountExpression,
  yearStart,
  yearEnd
) => {
  const groupedAmounts = await Model.aggregate([
    { $match: match },
    {
      $addFields: {
        dashboardDate: dateExpression,
        dashboardAmount: amountExpression,
      },
    },
    {
      $match: {
        dashboardDate: { $gte: yearStart, $lt: yearEnd },
      },
    },
    {
      $group: {
        _id: {
          $month: {
            date: "$dashboardDate",
            timezone: "Asia/Kolkata",
          },
        },
        amount: { $sum: { $ifNull: ["$dashboardAmount", 0] } },
      },
    },
  ]);
  const amounts = Array(12).fill(0);
  for (const result of groupedAmounts) {
    if (result._id >= 1 && result._id <= 12) {
      amounts[result._id - 1] = result.amount;
    }
  }
  return amounts;
};

const getMonthlyClosedTicketCounts = async (match, yearStart, yearEnd) => {
  const groupedCounts = await Ticket.aggregate([
    { $match: { ...match, status: "Closed" } },
    {
      $addFields: {
        dashboardDate: { $ifNull: ["$closedAt", "$updatedAt"] },
      },
    },
    {
      $match: {
        dashboardDate: { $gte: yearStart, $lt: yearEnd },
      },
    },
    {
      $group: {
        _id: {
          $month: {
            date: "$dashboardDate",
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
  const ticketMatch = userIds ? { userId: { $in: userIds } } : {};
  const [invoices, ticketsCreated, ticketsClosed] = await Promise.all([
    getMonthlyCounts(Invoice, invoiceMatch, yearStart, yearEnd),
    getMonthlyCounts(Ticket, ticketMatch, yearStart, yearEnd),
    getMonthlyClosedTicketCounts(ticketMatch, yearStart, yearEnd),
  ]);
  const paymentMatch = {
    paymentStatus: "Completed",
    ...(userIds && { userId: { $in: userIds } }),
  };
  const onlinePaymentMatch = {
    status: "Paid",
    ...(userIds && { userId: { $in: userIds } }),
  };
  const [invoiceAmounts, paymentAmounts, onlinePaymentAmounts] = await Promise.all([
    getMonthlyAmounts(
      Invoice,
      invoiceMatch,
      "$createdAt",
      "$amount",
      yearStart,
      yearEnd
    ),
    getMonthlyAmounts(
      Payment,
      paymentMatch,
      { $ifNull: ["$PaymentDate", "$createdAt"] },
      { $ifNull: ["$amountToBePaid", "$totalAmount"] },
      yearStart,
      yearEnd
    ),
    getMonthlyAmounts(
      PlanPayment,
      onlinePaymentMatch,
      { $ifNull: ["$processedAt", "$createdAt"] },
      "$amount",
      yearStart,
      yearEnd
    ),
  ]);
  const receivedPaymentAmounts = paymentAmounts.map(
    (amount, index) => amount + onlinePaymentAmounts[index]
  );

  return successResponse(res, "Monthly dashboard statistics fetched successfully", {
    year,
    registrations,
    invoices,
    ticketsCreated,
    ticketsClosed,
    invoiceAmounts,
    paymentAmounts: receivedPaymentAmounts,
  });
});
