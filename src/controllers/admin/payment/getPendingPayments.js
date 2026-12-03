const Payment = require('../../../models/payment');
const { errorResponse } = require('../../../utils/responseHandler');
const AppError = require("../../../utils/AppError");

exports.getPendingPayments = async (req, res) => {
  try {
    const pendingPayments = await Payment.find({
      paymentStatus: 'Pending',
      amountToBePaid: { $gt: 0 },
    })
      .populate({
        path: 'userId',
        select: 'generalInformation.name generalInformation.username generalInformation.email'
      })
      .populate({
        path: 'addedById',
        select: 'adminName resellerName lcoName staffName name'
      })
      .select('ReceiptNo userId totalAmount amountToBePaid dueAmount PaymentDate PaymentMode paymentStatus addedById addedByType addedByRole addedByName');
    console.log(pendingPayments);
    return res.status(200).json({
      status: true,
      message: 'Pending payments fetched successfully',
      data: pendingPayments,
      total: pendingPayments.length,
      summary: {
        count: pendingPayments.length,
        amount: pendingPayments.reduce(
          (sum, payment) => sum + Number(payment.amountToBePaid || 0),
          0
        ),
      },
    });
  } catch (error) {
    errorResponse(res, 'Failed to fetch pending payments', error.message);
  }
};