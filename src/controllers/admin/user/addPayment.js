const User = require("../../../models/user");
const Payment = require("../../../models/payment");
const AddUserWallet = require("../../../models/AddUserWallet");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const generateReceiptNo = require("../../../utils/generateReceiptNo");
const { createLog } = require("../../../utils/userLogActivity");
const { sendWhatsappNotification } = require("../../../services/whatsappService");
const getWalletTransactionEffect = require("../../../utils/walletTransaction");
const mongoose = require("mongoose");
const { getLedgerCreator } = require("../../../utils/ledgerCreator");
const { syncUserLedger } = require("../../../services/customerLedger");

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

  if (!userId || typeof paymentMode !== "string" || !paymentMode.trim()) {
    return next(new AppError("Required fields missing", 400));
  }

  const requestedAmount = Number(amountToBePaid);
  const isFullPaid = fullPaid === true || fullPaid === "true";
  if (!isFullPaid && (!Number.isFinite(requestedAmount) || requestedAmount <= 0)) {
    return next(new AppError("Invalid amount to be paid", 400));
  }

  const parsedPaymentDate = paymentDate ? new Date(paymentDate) : new Date();
  if (Number.isNaN(parsedPaymentDate.getTime())) {
    return next(new AppError("Enter a valid payment date", 400));
  }

  const imageProof = req.files?.imageProof?.[0]?.path || "";
  const session = await mongoose.startSession();
  let payment;
  let walletBalance;
  let creditBalance;
  let paidAmount;

  try {
    await session.withTransaction(async () => {
      const user = await User.findById(userId).session(session);
      if (!user) throw new AppError("User not found", 404);

      const openingBalance = Number(user.walletBalance || 0);
      if (isFullPaid) {
        if (openingBalance >= 0) {
          throw new AppError("No due to clear for this user", 400);
        }
        paidAmount = Math.abs(openingBalance);
      } else {
        paidAmount = requestedAmount;
      }

      payment = await Payment.findOne({
        userId,
        paymentStatus: "Pending",
        amountToBePaid: 0,
      })
        .sort({ createdAt: 1 })
        .session(session);

      if (!payment) {
        payment = await Payment.findOne({
          userId,
          paymentStatus: "Pending",
        })
          .sort({ createdAt: 1 })
          .session(session);
      }

      if (!payment) {
        payment = new Payment({
          ReceiptNo: await generateReceiptNo(),
          userId,
        });
      }

      const walletHistory = await AddUserWallet.findOne({
        paymentId: payment._id,
      }).session(session);
      const walletDelta =
        getWalletTransactionEffect(paidAmount, "Credit") -
        (walletHistory
          ? getWalletTransactionEffect(
              walletHistory.amountToBePaid,
              payment.transactionType ||
                walletHistory.transactionType ||
                "Credit"
            )
          : 0) -
        Number(payment.walletAdjustmentEffect || 0);
      walletBalance = openingBalance + walletDelta;
      creditBalance = Math.max(walletBalance, 0);

      user.walletBalance = walletBalance;
      user.creditBalance = creditBalance;
      await user.save({ session });

      payment.paymentSource = "wallet_top_up";
      payment.invoiceId = undefined;
      payment.transactionType = "Credit";
      payment.walletAdjustmentEffect = 0;
      const creator = getLedgerCreator(req.user);
      payment.addedById = creator.createdById;
      payment.addedByType = creator.createdByModel;
      payment.addedByRole = creator.createdByRole;
      payment.addedByName = creator.createdByName;
      payment.totalAmount = paidAmount;
      payment.amountToBePaid = paidAmount;
      payment.dueAmount = walletBalance;
      payment.PaymentDate = parsedPaymentDate;
      payment.PaymentMode = paymentMode.trim();
      payment.transactionNo = transactionNo || "";
      payment.comment =
        comments || payment.comment || "Wallet payment awaiting confirmation";
      payment.paymentProof = imageProof || payment.paymentProof || "";
      payment.fullPaid = isFullPaid;
      payment.sms = sms === true || sms === "true";
      payment.paymentStatus = "Pending";
      await payment.save({ session });

      if (walletHistory) {
        walletHistory.amountToBePaid = paidAmount;
        walletHistory.transactionType = "Credit";
        walletHistory.dueAmount = walletBalance;
        walletHistory.creditBalance = creditBalance;
        walletHistory.fullPaid = isFullPaid;
        walletHistory.paymentMode = paymentMode.trim();
        walletHistory.transactionNo = transactionNo || "";
        walletHistory.comments = payment.comment;
        walletHistory.imageProof = payment.paymentProof || "";
        walletHistory.sms = payment.sms;
        await walletHistory.save({ session });
      } else {
        await AddUserWallet.create(
          [
            {
              userId,
              paymentId: payment._id,
              totalAmount: openingBalance,
              amountToBePaid: paidAmount,
              transactionType: "Credit",
              dueAmount: walletBalance,
              creditBalance,
              fullPaid: isFullPaid,
              paymentMode: paymentMode.trim(),
              transactionNo: transactionNo || "",
              comments: payment.comment,
              imageProof: payment.paymentProof || "",
              sms: payment.sms,
            },
          ],
          { session }
        );
      }
    });
  } finally {
    await session.endSession();
  }

  await syncUserLedger(userId);

  createLog({
    userId,
    type: "Wallet Payment Added",
    description: `Payment of ${paidAmount} added and wallet updated for ${userId}`,
    details: {
      paymentId: payment._id,
      amountToBePaid: paidAmount,
      paymentMode,
      transactionNo,
      walletBalance,
      paymentStatus: "Pending",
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

  return res.status(200).json({
    status: true,
    message: "Payment saved as pending and wallet updated successfully",
    walletBalance,
    creditBalance,
    payment,
  });
});
