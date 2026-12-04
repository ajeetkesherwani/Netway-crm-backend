const Payment = require("../../../models/payment");
const PlanPayment = require("../../../models/planPayment");
const AddUserWallet = require("../../../models/AddUserWallet");
const User = require("../../../models/user");
const catchAsync = require("../../../utils/catchAsync");

exports.getFilteredPayments = catchAsync(async (req, res) => {
  const {
    userId,
    name,
    fromDate,
    toDate,
    status,
    area,
    zone,
    reseller,
    lco,
    createdBy,
      paymentStatus,
  } = req.query;

  /* -------------------------
     PAYMENT FILTER
  ------------------------- */
  const paymentFilter = {};

  if (createdBy) paymentFilter.addedById = createdBy;

  if (paymentStatus) {
    const normalized = paymentStatus.trim();
    if (normalized === "Completed" || normalized === "Pending") {
      paymentFilter.paymentStatus = normalized; // Exact match
    } else {
      paymentFilter.paymentStatus = {
        $regex: new RegExp(`^${normalized}$`, "i")
      };
    }
  }

  if (paymentStatus?.trim().toLowerCase() === "pending") {
    paymentFilter.amountToBePaid = { $gt: 0 };
  }

//   if (paymentStatus) {
//   paymentFilter.paymentStatus = paymentStatus; 
//   // "Pending" | "Completed"
// }

  if (fromDate || toDate) {
    paymentFilter.createdAt = {};
    if (fromDate) paymentFilter.createdAt.$gte = new Date(fromDate);
    if (toDate) {
      const endOfDay = new Date(toDate);
      endOfDay.setHours(23, 59, 59, 999);
      paymentFilter.createdAt.$lte = endOfDay;
    }
  }

  /* -------------------------
     USER FILTER
  ------------------------- */
  const userFilter = {};

  if (userId) userFilter._id = userId;

if (name) {
  const escapedName = name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const searchRegex = { $regex: escapedName, $options: "i" };

  userFilter.$or = [
    { "generalInformation.name": searchRegex },
    { "generalInformation.username": searchRegex },
    { "generalInformation.UserId": searchRegex },
    { "generalInformation.phone": searchRegex },   
    { "generalInformation.email": searchRegex },     
  ];
}

  if (status) {
    const statusMap = {
      active: "active",
      inactive: "Inactive",
      suspended: "Suspend",
    };
    userFilter.status = statusMap[status.toLowerCase()] || status;
  }
  if (area) userFilter["addressDetails.area"] = area;
  if (zone) userFilter["addressDetails.subZone"] = zone;


if (reseller) {
  userFilter["generalInformation.createdFor.id"] = reseller;
  userFilter["generalInformation.createdFor.type"] = {
    $in: ["Retailer", "Reseller"]
  };
}

if (lco) {
  userFilter["generalInformation.createdFor.id"] = lco;
  userFilter["generalInformation.createdFor.type"] = "Lco";
}

  /* -------------------------
     FIND USERS FIRST
  ------------------------- */
  if (Object.keys(userFilter).length > 0) {
    const users = await User.find(userFilter).select("_id");
    const userIds = users.map((u) => u._id);

    if (userIds.length === 0) {
      return res.json({
        data: [],
        total: 0,
        summary: {
          count: 0,
          amount: 0,
        },
      });
    }

    paymentFilter.userId = { $in: userIds };
  }

  /* -------------------------
     FINAL QUERY
  ------------------------- */
  const payments = await Payment.find(paymentFilter)
    .populate("userId", "generalInformation status walletBalance")
    .populate("addedById", "adminName resellerName lcoName staffName name")
    .populate({
      path: "invoiceId",
      select:
        "invoiceNumber amount paidAmount adminAmount lcoAmount resellerAmount package packageName packageType duration comment paymentStatus",
      populate: {
        path: "package",
        select: "name validity typeOfPlan categoryOfPlan basePrice offerPrice isOtt isIptv",
      },
    })
    .sort({ createdAt: -1 });
    console.log(payments, "payments");

  const paymentIds = payments.map((payment) => payment._id);
  const walletHistory = await AddUserWallet.find({
    paymentId: { $in: paymentIds },
  })
    .select("paymentId amountToBePaid transactionType")
    .lean();
  const walletHistoryByPaymentId = new Map(
    walletHistory.map((history) => [
      String(history.paymentId),
      {
        amount: Number(history.amountToBePaid || 0),
        transactionType: history.transactionType || "Credit",
      },
    ])
  );
  const paymentsWithWalletBalance = payments.map((payment) => {
    const paymentData = payment.toObject();
    const walletHistory = walletHistoryByPaymentId.get(String(payment._id));
    paymentData.walletCreditedAmount = walletHistory?.amount || 0;
    paymentData.walletCreditedType =
      walletHistory?.transactionType || payment.transactionType || "Credit";
    return paymentData;
  });

  const paidPlanPayments =
    paymentStatus?.trim().toLowerCase() === "completed" && !createdBy
      ? await PlanPayment.find({
          status: "Paid",
          ...(paymentFilter.createdAt && {
            createdAt: paymentFilter.createdAt,
          }),
          ...(paymentFilter.userId && { userId: paymentFilter.userId }),
        })
          .populate("userId", "generalInformation status walletBalance")
          .populate(
            "packageId",
            "name validity typeOfPlan categoryOfPlan basePrice offerPrice isOtt isIptv"
          )
          .populate({
            path: "invoiceId",
            select:
              "invoiceNumber amount paidAmount adminAmount lcoAmount resellerAmount package packageName packageType duration comment paymentStatus",
            populate: {
              path: "package",
              select: "name validity typeOfPlan categoryOfPlan basePrice offerPrice isOtt isIptv",
            },
          })
          .sort({ createdAt: -1 })
          .lean()
      : [];
  const normalizedPlanPayments = paidPlanPayments.map((payment) => ({
    ...payment,
    recordType: "PlanPayment",
    invoiceNumber: payment.invoiceId?.invoiceNumber || "",
    ReceiptNo: payment.invoiceId?.invoiceNumber || "",
    invoiceId: payment.invoiceId,
    totalAmount: payment.amount,
    amountToBePaid: payment.amount,
    dueAmount: 0,
    PaymentDate: payment.processedAt || payment.createdAt,
    PaymentMode: "Online (CCAvenue)",
    paymentStatus: "Completed",
    orderId: payment.orderId,
    transactionNo: payment.gatewayTrackingId || "",
    packageName: payment.packageId?.name || "",
    payBy: "Customer",
    addedByName: "Customer",
    addedByRole: "User",
  }));
  const data = [...paymentsWithWalletBalance, ...normalizedPlanPayments].sort(
    (a, b) =>
      new Date(b.createdAt || b.PaymentDate) -
      new Date(a.createdAt || a.PaymentDate)
  );
  const totalAmount = data.reduce(
    (sum, payment) =>
      sum +
      Number(
        payment.amountToBePaid ?? payment.amount ?? payment.totalAmount ?? 0
      ),
    0
  );

  res.json({
    data,
    total: data.length,
    summary: {
      count: data.length,
      amount: totalAmount,
    },
  });
});
