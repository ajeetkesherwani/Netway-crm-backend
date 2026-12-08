const mongoose = require("mongoose");
const BillingType = require("../../../models/billingType");
const Package = require("../../../models/package");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const { successResponse } = require("../../../utils/responseHandler");

exports.getBillingTypes = catchAsync(async (req, res) => {
  const billingTypes = await BillingType.find().sort({ createdAt: -1 });
  successResponse(res, "Billing types fetched successfully", billingTypes);
});

exports.createBillingType = catchAsync(async (req, res, next) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name) return next(new AppError("Billing type name is required", 400));
  if (!req.user?._id) return next(new AppError("Authenticated user ID is required", 401));

  const billingType = await BillingType.create({
    name,
    createdById: req.user._id,
  });

  successResponse(res, "Billing type created successfully", billingType, 201);
});

exports.updateBillingType = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!mongoose.isValidObjectId(id)) {
    return next(new AppError("Invalid billing type ID", 400));
  }
  if (!name) return next(new AppError("Billing type name is required", 400));

  const isAssignedToPackage = await Package.exists({ billingTypeId: id });
  if (isAssignedToPackage) {
    return next(new AppError("Billing type is in use by a package and cannot be edited", 409));
  }

  const billingType = await BillingType.findByIdAndUpdate(
    id,
    { $set: { name } },
    { new: true, runValidators: true }
  );
  if (!billingType) return next(new AppError("Billing type not found", 404));

  successResponse(res, "Billing type updated successfully", billingType);
});

exports.deleteBillingType = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) {
    return next(new AppError("Invalid billing type ID", 400));
  }

  const isAssignedToPackage = await Package.exists({ billingTypeId: id });
  if (isAssignedToPackage) {
    return next(new AppError("Billing type is assigned to a package and cannot be deleted", 409));
  }

  const billingType = await BillingType.findByIdAndDelete(id);
  if (!billingType) return next(new AppError("Billing type not found", 404));

  successResponse(res, "Billing type deleted successfully", billingType);
});
