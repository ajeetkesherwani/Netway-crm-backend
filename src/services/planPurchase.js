const mongoose = require("mongoose");
const AppError = require("../utils/AppError");
const Package = require("../models/package");
const PriceBook = require("../models/priceBook");
const PurchasedPlan = require("../models/purchasedPlan");
const UserPlanHistory = require("../models/userPlanHistory");
const { createHistory } = require("../utils/userPlanHistory");
const calculatePlanExpiry = require("../utils/calculatePlanExpiry");

const getPlanPrice = async (user, packageId) => {
  if (!mongoose.Types.ObjectId.isValid(packageId)) {
    throw new AppError("Invalid packageId", 400);
  }

  if (user.generalInformation?.createdFor?.type === "Admin") {
    const matchedPackage = await Package.findById(packageId).lean();
    if (!matchedPackage) throw new AppError("Package not found", 404);
    return { matchedPackage, amount: Number(matchedPackage.basePrice) };
  }

  const priceBook = await PriceBook.findOne({
    "package.packageId": packageId,
  }).lean();
  const matchedPackage = priceBook?.package?.find(
    (item) => item.packageId.toString() === packageId
  );
  if (!matchedPackage) throw new AppError("Package not found", 404);

  return {
    matchedPackage,
    amount: Number(matchedPackage.retailerPrice),
  };
};

const activatePaidPlan = async ({
  userId,
  packageId,
  amount,
  orderId,
  validity,
  duration,
}) => {
  let purchasedPlan = await PurchasedPlan.findOne({
    userId,
    packageId,
    $or: [
      { transactionId: orderId },
      { "renewals.transactionId": orderId },
    ],
  });

  if (!purchasedPlan) {
    purchasedPlan = await PurchasedPlan.findOne({ userId, packageId });
    const now = new Date();
    const previousExpiryDate = purchasedPlan?.expiryDate;
    const renewalStart =
      previousExpiryDate && previousExpiryDate > now ? previousExpiryDate : now;
    const newExpiryDate = calculatePlanExpiry(renewalStart, duration, validity);

    if (purchasedPlan) {
      purchasedPlan.renewals.push({
        previousExpiryDate,
        newExpiryDate,
        amountPaid: amount,
        transactionId: orderId,
        paymentMethod: "Online",
        renewedOn: now,
        isPaymentReceived: true,
        status: "active",
      });
      purchasedPlan.expiryDate = newExpiryDate;
      purchasedPlan.status = "active";
      purchasedPlan.isRenewed = true;
      purchasedPlan.isPaymentReceived = true;
      await purchasedPlan.save();
    } else {
      purchasedPlan = await PurchasedPlan.create({
        userId,
        packageId,
        amountPaid: amount,
        transactionId: orderId,
        purchasedByRole: "User",
        purchasedById: userId,
        paymentMethod: "Online",
        isPaymentReceived: true,
        expiryDate: newExpiryDate,
        status: "active",
        startDate: now,
      });
    }
  }

  const historyExists = await UserPlanHistory.exists({ transactionId: orderId });
  if (!historyExists) {
    const isRenewal = purchasedPlan.renewals.some(
      (renewal) => renewal.transactionId === orderId
    );
    await createHistory(
      userId,
      packageId,
      amount,
      isRenewal ? "renewal" : "purchase",
      "Online",
      orderId,
      ""
    );
  }

  return purchasedPlan;
};

module.exports = { getPlanPrice, activatePaidPlan };
