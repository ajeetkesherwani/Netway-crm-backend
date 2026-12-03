const Payment = require("../../../models/payment");
const PlanPayment = require("../../../models/planPayment");
const User = require("../../../models/user");
const catchAsync = require("../../../utils/catchAsync");

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getUserFilter = (query) => {
  const userFilter = {};

  if (query.userId) userFilter._id = query.userId;
  if (query.name?.trim()) {
    const search = { $regex: escapeRegex(query.name.trim()), $options: "i" };
    userFilter.$or = [
      { "generalInformation.name": search },
      { "generalInformation.username": search },
      { "generalInformation.UserId": search },
      { "generalInformation.phone": search },
      { "generalInformation.email": search },
    ];
  }
  if (query.status) {
    const statusMap = {
      active: "active",
      inactive: "Inactive",
      suspended: "Suspend",
    };
    userFilter.status =
      statusMap[query.status.toLowerCase()] || query.status;
  }
  if (query.area) userFilter["addressDetails.area"] = query.area;
  if (query.zone) userFilter["addressDetails.subZone"] = query.zone;
  if (query.reseller) {
    userFilter["generalInformation.createdFor.id"] = query.reseller;
    userFilter["generalInformation.createdFor.type"] = {
      $in: ["Retailer", "Reseller"],
    };
  }
  if (query.lco) {
    userFilter["generalInformation.createdFor.id"] = query.lco;
    userFilter["generalInformation.createdFor.type"] = "Lco";
  }

  return userFilter;
};

const getDateFilter = ({ fromDate, toDate }) => {
  if (!fromDate && !toDate) return {};
  const createdAt = {};
  if (fromDate) createdAt.$gte = new Date(fromDate);
  if (toDate) {
    const endOfDay = new Date(toDate);
    endOfDay.setHours(23, 59, 59, 999);
    createdAt.$lte = endOfDay;
  }
  return { createdAt };
};

const getResellerId = (user) => {
  const createdFor = user?.generalInformation?.createdFor;
  if (!["Retailer", "Reseller"].includes(createdFor?.type)) return "";
  const id = createdFor.id;
  return id?._id ? String(id._id) : id ? String(id) : "";
};

const getPaymentAmount = (payment) =>
  Number(payment.amountToBePaid ?? payment.amount ?? payment.totalAmount ?? 0);

const normalizePlanPayment = (payment) => {
  const user = payment.userId;
  return {
    _id: payment._id,
    userId: user,
    resellerId: getResellerId(user),
    invoiceNumber: payment.invoiceId?.invoiceNumber || "",
    ReceiptNo: payment.invoiceId?.invoiceNumber || "",
    totalAmount: payment.amount,
    amountToBePaid: payment.amount,
    PaymentMode: "Online",
    PaymentDate: payment.processedAt || payment.createdAt,
    createdAt: payment.createdAt,
    payBy: "Customer",
    addedByName: "Customer",
    addedByRole: "User",
    orderId: payment.orderId,
    transactionNo: payment.gatewayTrackingId || "",
    gatewayOrderStatus: payment.gatewayOrderStatus || "",
    paymentStatus: payment.status,
    packageName: payment.packageId?.name || "",
  };
};

const normalizePayment = (payment) => ({
  ...payment,
  resellerId: getResellerId(payment.userId),
  invoiceNumber: payment.invoiceId?.invoiceNumber || payment.ReceiptNo || "",
  payBy:
    payment.addedByRole ||
    payment.addedByType ||
    payment.userId?.generalInformation?.username ||
    "—",
  orderId: payment.transactionNo || "",
  gatewayOrderStatus: "",
});

const getFailedPayments = catchAsync(async (req, res) => {
  const userFilter = getUserFilter(req.query);
  const userIds = Object.keys(userFilter).length
    ? await User.find(userFilter).distinct("_id")
    : null;

  if (userIds && userIds.length === 0) {
    return res.json({
      data: [],
      total: 0,
      summary: { count: 0, amount: 0 },
    });
  }

  const paymentFilter = { paymentStatus: "Failed", ...getDateFilter(req.query) };
  const planPaymentFilter = {
    status: "Failed",
    ...getDateFilter(req.query),
  };
  if (req.query.createdBy) {
    paymentFilter.addedById = req.query.createdBy;
  }
  if (userIds) {
    paymentFilter.userId = { $in: userIds };
    planPaymentFilter.userId = { $in: userIds };
  }

  const [payments, planPayments] = await Promise.all([
    Payment.find(paymentFilter)
      .populate("userId", "generalInformation status")
      .populate("invoiceId", "invoiceNumber")
      .sort({ createdAt: -1 })
      .lean(),
    req.query.createdBy
      ? Promise.resolve([])
      : PlanPayment.find(planPaymentFilter)
          .populate("userId", "generalInformation status")
          .populate("packageId", "name")
          .populate("invoiceId", "invoiceNumber")
          .sort({ createdAt: -1 })
          .lean(),
  ]);

  const data = [
    ...payments.map(normalizePayment),
    ...planPayments.map(normalizePlanPayment),
  ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const totalAmount = data.reduce((sum, payment) => sum + getPaymentAmount(payment), 0);
  return res.json({
    data,
    total: data.length,
    summary: {
      count: data.length,
      amount: totalAmount,
    },
  });
});

const getUnconfirmedPayments = catchAsync(async (req, res) => {
  if (req.query.createdBy) {
    return res.json({
      data: [],
      total: 0,
      summary: { count: 0, amount: 0 },
    });
  }

  const userFilter = getUserFilter(req.query);
  const userIds = Object.keys(userFilter).length
    ? await User.find(userFilter).distinct("_id")
    : null;

  if (userIds && userIds.length === 0) {
    return res.json({
      data: [],
      total: 0,
      summary: { count: 0, amount: 0 },
    });
  }

  const paymentFilter = {
    status: { $in: ["Pending", "Processing"] },
    ...getDateFilter(req.query),
  };
  if (userIds) paymentFilter.userId = { $in: userIds };

  const payments = await PlanPayment.find(paymentFilter)
    .populate("userId", "generalInformation status")
    .populate("packageId", "name")
    .populate("invoiceId", "invoiceNumber")
    .sort({ createdAt: -1 })
    .lean();
  const data = payments.map(normalizePlanPayment);

  const totalAmount = data.reduce((sum, payment) => sum + getPaymentAmount(payment), 0);
  return res.json({
    data,
    total: data.length,
    summary: {
      count: data.length,
      amount: totalAmount,
    },
  });
});

module.exports = { getFailedPayments, getUnconfirmedPayments };
