const Payment = require('../../../models/payment');
const { successResponse, errorResponse } = require('../../../utils/responseHandler');
const AppError = require("../../../utils/AppError");

exports.getCompletePayments = async (req, res) => {
  try {
    const completePayments = await Payment.find({ paymentStatus: 'Completed' })
      .populate({
        path: 'userId',
        select: 'generalInformation.name generalInformation.username generalInformation.email'
      })
      .populate({
        path: 'addedById',
        select: 'adminName resellerName lcoName staffName name'
      })
      .select('ReceiptNo userId totalAmount amountToBePaid dueAmount PaymentDate PaymentMode paymentStatus addedById addedByType addedByRole addedByName');
    console.log(completePayments);
    successResponse(res, 'Complete payments fetched successfully', completePayments);
  } catch (error) {
    errorResponse(res, 'Failed to fetch complete payments', error.message);
  }
};