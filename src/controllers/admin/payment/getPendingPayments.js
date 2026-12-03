const Payment = require('../../../models/payment');
const { successResponse, errorResponse } = require('../../../utils/responseHandler');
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
    successResponse(res, 'Pending payments fetched successfully', pendingPayments);
  } catch (error) {
    errorResponse(res, 'Failed to fetch pending payments', error.message);
  }
};