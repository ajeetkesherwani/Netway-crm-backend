const Payment = require("../../../models/payment");
const User = require("../../../models/user");
const catchAsync = require("../../../utils/catchAsync");
const { successResponse } = require("../../../utils/responseHandler");

exports.getPaymentOverview = catchAsync(async (req, res) => {
  const { role, _id } = req.user;
  const userScope = {};

  if (role === "Reseller") {
    userScope["generalInformation.createdFor.id"] = _id;
    userScope["generalInformation.createdFor.type"] = "Retailer";
  } else if (role === "Lco") {
    userScope["generalInformation.createdFor.id"] = _id;
    userScope["generalInformation.createdFor.type"] = "Lco";
  }

  const collectionFilter = { ...userScope, walletBalance: { $lt: 0 } };
  const [collectionSummary, userIds] = await Promise.all([
    User.aggregate([
      { $match: collectionFilter },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          amount: {
            $sum: { $multiply: [-1, "$walletBalance"] },
          },
        },
      },
    ]),
    ["Reseller", "Lco"].includes(role)
      ? User.distinct("_id", userScope)
      : Promise.resolve(null),
  ]);

  const paymentFilter = {
    paymentStatus: "Pending",
    amountToBePaid: { $gt: 0 },
  };
  if (userIds) paymentFilter.userId = { $in: userIds };

  const handoverSummary = await Payment.aggregate([
    { $match: paymentFilter },
    {
      $group: {
        _id: null,
        count: { $sum: 1 },
        amount: { $sum: "$amountToBePaid" },
      },
    },
  ]);

  return successResponse(res, "Payment overview fetched successfully", {
    collection: {
      count: collectionSummary[0]?.count || 0,
      amount: collectionSummary[0]?.amount || 0,
    },
    handover: {
      count: handoverSummary[0]?.count || 0,
      amount: handoverSummary[0]?.amount || 0,
    },
  });
});
