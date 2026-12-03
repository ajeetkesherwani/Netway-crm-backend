const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const { successResponse } = require("../../../utils/responseHandler");
const { syncUserLedger } = require("../../../services/customerLedger");
const User = require("../../../models/user");
const mongoose = require("mongoose");

exports.getUserLedger = catchAsync(async (req, res, next) => {
  const { userId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    return next(new AppError("Invalid user ID", 400));
  }

  const userExists = await User.exists({ _id: userId });
  if (!userExists) {
    return next(new AppError("User not found", 404));
  }

  const ledger = await syncUserLedger(userId);
  return successResponse(res, "Customer ledger fetched successfully", ledger);
});
