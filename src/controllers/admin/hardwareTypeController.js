const HardwareType = require("../../models/hardwareType");
const mongoose = require("mongoose");
const AppError = require("../../utils/AppError");
const catchAsync = require("../../utils/catchAsync");
const { successResponse } = require("../../utils/responseHandler");

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

exports.getHardwareTypes = catchAsync(async (req, res) => {
  const searchName = String(req.query.name || "").trim();
  const requestedPage = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(
    1000,
    Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
  );
  const filter = searchName
    ? { name: { $regex: escapeRegex(searchName), $options: "i" } }
    : {};

  const total = await HardwareType.countDocuments(filter);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(requestedPage, totalPages);
  const data = await HardwareType.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();

  res.status(200).json({
    status: true,
    message: "Hardware types fetched successfully",
    data,
    total,
    page,
    limit,
    totalPages,
  });
});

exports.getHardwareTypeById = catchAsync(async (req, res, next) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return next(new AppError("Invalid hardware type ID", 400));
  }

  const hardwareType = await HardwareType.findById(req.params.id).lean();
  if (!hardwareType) {
    return next(new AppError("Hardware type not found", 404));
  }

  return successResponse(res, "Hardware type fetched successfully", hardwareType);
});

exports.createHardwareType = catchAsync(async (req, res, next) => {
  const name = String(req.body.name || "").trim();
  if (!name) {
    return next(new AppError("Hardware type name is required", 400));
  }

  const existingType = await HardwareType.findOne({
    name: { $regex: `^${escapeRegex(name)}$`, $options: "i" },
  });
  if (existingType) {
    return next(new AppError("A hardware type with this name already exists", 409));
  }

  const hardwareType = await HardwareType.create({
    name,
    createdById: req.user._id,
    createdByRole: req.user.roleName || req.user.role,
  });

  return successResponse(
    res,
    "Hardware type created successfully",
    hardwareType,
    201
  );
});

exports.updateHardwareType = catchAsync(async (req, res, next) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return next(new AppError("Invalid hardware type ID", 400));
  }

  const name = String(req.body.name || "").trim();
  if (!name) {
    return next(new AppError("Hardware type name is required", 400));
  }

  const existingType = await HardwareType.findOne({
    _id: { $ne: req.params.id },
    name: { $regex: `^${escapeRegex(name)}$`, $options: "i" },
  });
  if (existingType) {
    return next(new AppError("A hardware type with this name already exists", 409));
  }

  const hardwareType = await HardwareType.findByIdAndUpdate(
    req.params.id,
    { name },
    { new: true, runValidators: true }
  );
  if (!hardwareType) {
    return next(new AppError("Hardware type not found", 404));
  }

  return successResponse(res, "Hardware type updated successfully", hardwareType);
});

exports.deleteHardwareType = catchAsync(async (req, res, next) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return next(new AppError("Invalid hardware type ID", 400));
  }

  const hardwareType = await HardwareType.findByIdAndDelete(req.params.id);
  if (!hardwareType) {
    return next(new AppError("Hardware type not found", 404));
  }

  return successResponse(res, "Hardware type deleted successfully", hardwareType);
});
