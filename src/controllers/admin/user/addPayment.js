const User = require("../../../models/user");
const Payment = require("../../../models/payment");
const AddUserWallet = require("../../../models/AddUserWallet");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const generateReceiptNo = require("../../../utils/generateReceiptNo");
const { createLog } = require("../../../utils/userLogActivity");
const { sendWhatsappNotification } = require("../../../services/whatsappService");
const mongoose = require("mongoose");

exports.addUserWalletPayment = catchAsync(async (req, res, next) => {
  const { userId } = req.params;
  const {
    amountToBePaid,
    paymentMode,
    transactionNo,
    comments,
    fullPaid,
    sms,
    paymentDate,
  } = req.body;

  if (!userId || !paymentMode) {
    return next(new AppError("Required fields missing", 400));
  }

  const user = await User.findById(userId);
  if (!user) {
    return next(new AppError("User not found", 404));
  }

  const currentBalance = Number(user.walletBalance || 0);
  let paidAmount = 0;

  // FULL PAID → only clears negative dues
  if (fullPaid === true || fullPaid === "true") {
    if (currentBalance >= 0) {
      return next(new AppError("No due to clear for this user", 400));
    }
    paidAmount = Math.abs(currentBalance);
  }
  // NORMAL PAYMENT (can be any amount)
  else {
    if (!amountToBePaid || Number(amountToBePaid) <= 0) {
      return next(new AppError("Invalid amount to be paid", 400));
    }
    paidAmount = Number(amountToBePaid);
  }

  const imageProof = req.files?.imageProof?.[0]?.path || "";
  const receiptNo = await generateReceiptNo();

  // ── Immediately update wallet balance ──────────────────────────────────────
  const session = await mongoose.startSession();
  let payment;
  let newWalletBalance;
  let creditBalance;

  try {
    await session.withTransaction(async () => {
      newWalletBalance = currentBalance + paidAmount;
      creditBalance = Math.max(newWalletBalance, 0);

      // Update user wallet right away
      user.walletBalance = newWalletBalance;
      user.creditBalance = creditBalance;
      await user.save({ session });

      // Create payment as Completed immediately
      payment = await Payment.create(
        [
          {
            ReceiptNo: receiptNo,
            userId,
            totalAmount: paidAmount,
            amountToBePaid: paidAmount,
            dueAmount: newWalletBalance,
            PaymentDate: paymentDate ? new Date(paymentDate) : new Date(),
            PaymentMode: paymentMode,
            transactionNo,
            comment: comments,
            paymentProof: imageProof,
            // paymentStatus: "Completed",
            fullPaid: fullPaid === true || fullPaid === "true",
            sms: sms === true || sms === "true",
          },
        ],
        { session }
      );
      payment = payment[0];

      // Create wallet history entry
      await AddUserWallet.create(
        [
          {
            userId,
            paymentId: payment._id,
            totalAmount: currentBalance,
            amountToBePaid: paidAmount,
            dueAmount: newWalletBalance,
            creditBalance,
            fullPaid: fullPaid === true || fullPaid === "true",
            paymentMode,
            transactionNo: transactionNo || "",
            comments: comments || "",
            imageProof,
            sms: sms === true || sms === "true",
          },
        ],
        { session }
      );
    });
  } finally {
    await session.endSession();
  }

  // Activity log (outside transaction, non-critical)
  createLog({
    userId,
    type: "Wallet Payment Added",
    description: `Payment of ${paidAmount} added and wallet updated for ${userId}`,
    details: {
      paymentId: payment._id,
      amountPaid: paidAmount,
      paymentMode,
      transactionNo,
      walletBalance: newWalletBalance,
      creditBalance,
      paymentStatus: "Completed",
      recordedById: req.user?._id,
      recordedByRole: req.user?.role,
    },
    addedBy: {
      id: req.user?._id,
      role: req.user?.role || "Admin",
      name: req.user?.name || req.user?.adminName,
    },
    ip: req.ip || req.headers["x-forwarded-for"],
    module: "wallet",
    targetType: "payment",
    targetId: payment._id,
    targetName: payment.ReceiptNo,
  }).catch((err) => console.error("[createLog] addPayment error:", err.message));

  // WhatsApp notification (non-critical)
  if (sms === true || sms === "true") {
    const freshUser = await User.findById(userId).select("generalInformation");
    const phone = freshUser?.generalInformation?.phone;
    if (phone) {
      sendWhatsappNotification(
        phone,
        "add_payment1",
        [freshUser.generalInformation?.name || "Customer", String(paidAmount)]
      ).catch((err) =>
        console.error("[WhatsApp] Notification failed in addPayment:", err.message)
      );
    }
  }

  res.status(200).json({
    status: true,
    message: "Payment added and wallet updated successfully",
    walletBalance: newWalletBalance,
    creditBalance,
    payment,
  });
});
