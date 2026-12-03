const Payment = require('../../../models/payment');
const { errorResponse } = require('../../../utils/responseHandler');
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
    return res.status(200).json({
      status: true,
      message: 'Complete payments fetched successfully',
      data: completePayments,
      total: completePayments.length,
      summary: {
        count: completePayments.length,
        amount: completePayments.reduce(
          (sum, payment) => sum + Number(payment.amountToBePaid || 0),
          0
        ),
      },
    });
  } catch (error) {
    errorResponse(res, 'Failed to fetch complete payments', error.message);
  }
};