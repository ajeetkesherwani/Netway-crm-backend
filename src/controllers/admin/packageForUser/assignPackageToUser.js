const UserPackage = require("../../../models/userPackage");
const Package = require("../../../models/package");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const { successResponse } = require("../../../utils/responseHandler");
const { createLog } = require("../../../utils/userLogActivity");
const addMonthsToDate = require("../../../utils/addMonthsToDate");

exports.assignPackageToUser = catchAsync(async (req, res, next) => {
  const userId = req.params.userId;
  const {
    packageId,
    packageName,
    validity,
    basePrice,
    customPrice,
    billType,
    startDate,
    endDate,
    hasOtt,
    hasIptv,
  } = req.body;

  console.log("req.body", req.body);
  const selectedPackage = await Package.findById(packageId).select(
    "duration fromDate toDate"
  );
  if (!selectedPackage) {
    return next(new AppError("Package not found", 404));
  }

  const hasDuration =
    Number.isInteger(selectedPackage.duration) && selectedPackage.duration > 0;
  const assignmentStartDate = hasDuration
    ? new Date()
    : startDate || selectedPackage.fromDate;
  const assignmentEndDate = hasDuration
    ? addMonthsToDate(assignmentStartDate, selectedPackage.duration)
    : endDate || selectedPackage.toDate;

  // Basic validation
  // if (!packageId || !packageName || !validity || !basePrice) {
  //   return next(new AppError("All fields are required", 400));
  // }

  // Check if the same package is already assigned and active
  const existingAssignment = await UserPackage.findOne({
    userId,
    packageId,
    status: "active",
  });

  if (existingAssignment) {
    return next(
      new AppError("This package is already assigned to the user.", 400)
    );
  }

  // Save package entry
  const newAssignment = await UserPackage.create({
    userId,
    packageId,
    packageName,
    validity,
    basePrice,
    billType,
    customPrice,
    status: "active",
    startDate: assignmentStartDate,
    endDate: assignmentEndDate,
    hasOtt,
    hasIptv,
  });

  await createLog({
    userId,
    type: "Package Assigned To User",
    description: `Package ${packageName} assigned to customer ${userId}`,
    details: {
      assignmentId: newAssignment._id,
      customerId: userId,
      packageId,
      packageName,
      validity,
      basePrice,
      customPrice,
      billType,
      startDate,
      endDate,
      hasOtt,
      hasIptv,
      status: newAssignment.status,
      assignedById: req.user._id,
      assignedByRole: req.user.role,
    },
    addedBy: { id: req.user._id, role: req.user.role || "Admin" },
    ip: req.ip || req.headers["x-forwarded-for"],
    module: "package-assignment",
    targetType: "userPackage",
    targetId: newAssignment._id,
    targetName: packageName,
  });

  return successResponse(res, "Package assigned successfully", newAssignment);
});
