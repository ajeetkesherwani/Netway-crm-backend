const Payment = require("../../../models/payment");
const PlanPayment = require("../../../models/planPayment");
const Invoice = require("../../../models/invoice");
const Package = require("../../../models/package");
const User = require("../../../models/user");
const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");
const { successResponse } = require("../../../utils/responseHandler");
const { activatePaidPlan } = require("../../../services/planPurchase");
const { createLog: createUserActivityLog } = require("../../../utils/userLogActivity");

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
    recordType: "PlanPayment",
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
  recordType: "Payment",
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

  const regularPaymentFilter = {
    paymentStatus: "Pending",
    gatewayReviewStatus: "Unconfirmed",
    ...getDateFilter(req.query),
  };
  if (userIds) regularPaymentFilter.userId = { $in: userIds };

  const [payments, regularPayments] = await Promise.all([
    PlanPayment.find(paymentFilter)
      .populate("userId", "generalInformation status")
      .populate("packageId", "name")
      .populate("invoiceId", "invoiceNumber")
      .sort({ createdAt: -1 })
      .lean(),
    Payment.find(regularPaymentFilter)
      .populate("userId", "generalInformation status")
      .populate("invoiceId", "invoiceNumber")
      .sort({ createdAt: -1 })
      .lean(),
  ]);
  const data = [
    ...payments.map(normalizePlanPayment),
    ...regularPayments.map(normalizePayment),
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

const updateFailedPayment = catchAsync(async (req, res, next) => {
  const { action, recordType } = req.body;
  const { id } = req.params;

  if (!["move-to-unconfirmed", "mark-success", "mark-failed"].includes(action)) {
    return next(new AppError("Choose a valid failed-payment action", 400));
  }

  if (!["PlanPayment", "Payment"].includes(recordType)) {
    return next(new AppError("Choose a valid payment record type", 400));
  }

  if (action === "move-to-unconfirmed") {
    const isPlanPayment = recordType === "PlanPayment";
    const payment = isPlanPayment
      ? await PlanPayment.findOneAndUpdate(
          { _id: id, status: "Failed" },
          { $set: { status: "Pending" }, $unset: { processedAt: "" } },
          { new: true }
        )
      : await Payment.findOneAndUpdate(
          { _id: id, paymentStatus: "Failed" },
          {
            $set: {
              paymentStatus: "Pending",
              gatewayReviewStatus: "Unconfirmed",
            },
          },
          { new: true }
        );

    if (!payment) return next(new AppError("Failed payment not found", 404));
    if (payment.invoiceId) {
      await Invoice.updateOne(
        { _id: payment.invoiceId },
        { $set: { paymentStatus: "Pending", paidAmount: 0 } }
      );
    }
    return successResponse(res, "Payment moved to unconfirmed payments", payment);
  }

  if (action === "mark-failed") {
    const isPlanPayment = recordType === "PlanPayment";
    const payment = isPlanPayment
      ? await PlanPayment.findOneAndUpdate(
          { _id: id, status: "Pending" },
          {
            $set: {
              status: "Failed",
              gatewayOrderStatus: "Admin Marked Failed",
              processedAt: new Date(),
            },
          },
          { new: true }
        )
      : await Payment.findOneAndUpdate(
          {
            _id: id,
            paymentStatus: "Pending",
            gatewayReviewStatus: "Unconfirmed",
          },
          {
            $set: { paymentStatus: "Failed" },
            $unset: { gatewayReviewStatus: "" },
          },
          { new: true }
        );

    if (!payment) {
      return next(new AppError("Unconfirmed payment not found or already processing", 409));
    }
    if (payment.invoiceId) {
      await Invoice.updateOne(
        { _id: payment.invoiceId },
        { $set: { paymentStatus: "Failed", paidAmount: 0 } }
      );
    }
    return successResponse(res, "Payment moved to failed payments", payment);
  }

  if (recordType !== "PlanPayment") {
    return next(new AppError("Use the receive-payment action for this payment", 400));
  }

  let previousStatus;
  const payment = await PlanPayment.findOneAndUpdate(
    { _id: id, status: { $in: ["Pending", "Failed"] } },
    {
      $set: { status: "Processing", gatewayOrderStatus: "Admin Confirmed" },
      $unset: { processedAt: "" },
    },
    { new: false }
  );
  if (!payment) return next(new AppError("Failed payment not found", 404));
  previousStatus = payment.status;
  payment.status = "Processing";

  try {
    const plan = await Package.findById(payment.packageId).lean();
    if (!plan) throw new AppError("Purchased plan package no longer exists", 404);

    const purchasedPlan = await activatePaidPlan({
      userId: payment.userId,
      packageId: payment.packageId,
      amount: payment.amount,
      orderId: payment.orderId,
      validity: plan.validity,
      duration: plan.duration,
    });

    if (payment.invoiceId) {
      await Invoice.updateOne(
        { _id: payment.invoiceId },
        { $set: { paymentStatus: "Paid", paidAmount: payment.amount } }
      );
    }

    payment.status = "Paid";
    payment.purchasedPlanId = purchasedPlan._id;
    payment.processedAt = new Date();
    await payment.save();

    await createUserActivityLog({
      userId: payment.userId,
      type: "Plan Payment Manually Confirmed",
      description: `Plan payment ${payment.orderId} manually confirmed by admin`,
      details: {
        paymentId: payment._id,
        planId: purchasedPlan._id,
        packageId: payment.packageId,
        packageName: plan.name,
        amountPaid: payment.amount,
        transactionId: payment.orderId,
        paymentStatus: "Paid",
        performedById: req.user?._id,
        performedByRole: req.user?.role || "Admin",
      },
      addedBy: {
        id: req.user?._id,
        role: req.user?.role || "Admin",
        name: req.user?.name || req.user?.adminName,
      },
      module: "purchased-plan",
      targetType: "planPayment",
      targetId: payment._id,
      targetName: payment.orderId,
    });

    return successResponse(res, "Payment marked successful and plan activated", payment);
  } catch (error) {
    await PlanPayment.updateOne(
      { _id: payment._id, status: "Processing" },
      { $set: { status: previousStatus }, $unset: { processedAt: "" } }
    );
    throw error;
  }
});

module.exports = { getFailedPayments, getUnconfirmedPayments, updateFailedPayment };
