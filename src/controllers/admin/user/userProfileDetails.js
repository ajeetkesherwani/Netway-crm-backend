const User = require("../../../models/user");
const PurchasedPlan = require("../../../models/purchasedPlan");
const Log = require("../../../models/activityLog");
const Payment = require("../../../models/payment");
const AddUserWallet = require("../../../models/AddUserWallet");
const Ticket = require("../../../models/ticket");
const Zone = require("../../../models/zone");
const SubZone = require("../../../models/subZone");
const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");

exports.getUserFullDetails = catchAsync(async (req, res, next) => {
  const { userId } = req.params;

  // USER BASIC DETAILS
  const user = await User.findById(userId)
    .populate("generalInformation.createdBy.id")
    .populate("generalInformation.selsExecutive")
    .populate("generalInformation.installationBy")
    .populate("addressDetails.area")
    .populate("addressDetails.subZone")
    .populate("packageInfomation.packageId")
    .lean();
  console.log("user", user);

  if (!user) {
    return next(new AppError("User not found", 404));
  }

  // Explicitly add IPACCT IDs to the root level for easy access in frontend
  user.ipactId = user.generalInformation?.ipactId || "";
  user.ipacctCustomerId = user.generalInformation?.ipacctCustomerId || "";

  // USER PURCHASED PLANS
  const purchasedPlans = await PurchasedPlan.find({ userId })
    .populate("userId", "generalInformation.name generalInformation.username")  
    .populate("purchasedById")
    .populate("packageId")
    .lean();
    console.log("purchedPlans", purchasedPlans)

    //user payment histor
    const walletHistory = await AddUserWallet.find({ userId })
      .select("paymentId comments amountToBePaid transactionType")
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
    const legacyWalletPaymentIds = walletHistory
      .filter(
        (history) =>
          history.paymentId &&
          !/plan purchase/i.test(history.comments || "")
      )
      .map((history) => history.paymentId);

    const userPayments = await Payment.find({
      userId,
      $or: [
        { paymentSource: "wallet_top_up" },
        {
          _id: { $in: legacyWalletPaymentIds },
          paymentSource: { $exists: false },
        },
      ],
    })
      .sort({ createdAt: -1 })
      .lean();
    const payments = userPayments.map((payment) => {
      const walletHistory = walletHistoryByPaymentId.get(String(payment._id));
      return {
        ...payment,
        walletCreditedAmount: walletHistory?.amount || 0,
        walletCreditedType:
          walletHistory?.transactionType ||
          payment.transactionType ||
          "Credit",
      };
    });

  // USER LOGS
  const logs = await Log.find({ userId }).sort({ createdAt: -1 }).lean();

  //user Tickets
  const tickets = await Ticket.find({ userId })  .populate({
    path: "assignToId",
    select: "name lcoName resellerName"
  })
  .sort({ createdAt: -1 }).lean();

  // RETURN RESPONSE WITHOUT EXTRA 'data' WRAPPER
  return res.status(200).json({
    status: true,
    message: "User full data fetched successfully",
    userDetails: user,
    purchasedPlans,
    logs,
    payments,
    tickets
  });
});

