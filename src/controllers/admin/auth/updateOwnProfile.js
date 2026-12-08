const Admin = require("../../../models/admin");
const Staff = require("../../../models/Staff");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");

exports.updateOwnProfile = catchAsync(async (req, res, next) => {
  const accountType = String(req.user.accountType || "").toLowerCase();
  const Model = accountType === "admin" ? Admin : accountType === "staff" ? Staff : null;

  if (!Model) {
    return next(new AppError("Profile editing is available for admin and staff accounts only.", 403));
  }

  const updates = {};
  const { name, email, phoneNo, address, bio } = req.body;

  if (name !== undefined) {
    if (typeof name !== "string" || !name.trim()) {
      return next(new AppError("Name is required.", 400));
    }
    updates.name = name.trim();
    if (accountType === "staff") updates.staffName = name.trim();
  }

  if (email !== undefined) {
    if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return next(new AppError("A valid email address is required.", 400));
    }
    updates.email = email.trim();
  }

  if (phoneNo !== undefined) {
    if (typeof phoneNo !== "string" || !/^\d{10}$/.test(phoneNo.trim())) {
      return next(new AppError("Phone number must contain exactly 10 digits.", 400));
    }
    updates.phoneNo = phoneNo.trim();
  }

  for (const field of ["address", "bio"]) {
    if (req.body[field] !== undefined) {
      if (typeof req.body[field] !== "string") {
        return next(new AppError(`${field} must be a string.`, 400));
      }
      updates[field] = req.body[field].trim();
    }
  }

  if (Object.keys(updates).length === 0) {
    return next(new AppError("At least one profile field is required.", 400));
  }

  if (updates.email) {
    const [existingAdmin, existingStaff] = await Promise.all([
      Admin.findOne({ email: updates.email, _id: { $ne: req.user._id } }).select("_id"),
      Staff.findOne({ email: updates.email, _id: { $ne: req.user._id } }).select("_id"),
    ]);

    if (existingAdmin || existingStaff) {
      return next(new AppError("This email address is already in use.", 409));
    }
  }

  const updatedUser = await Model.findByIdAndUpdate(req.user._id, updates, {
    new: true,
    runValidators: true,
  }).populate("role");

  if (!updatedUser) {
    return next(new AppError("User not found.", 404));
  }

  return res.status(200).json({
    success: true,
    status: true,
    message: "Profile updated successfully.",
    data: {
      user: {
        _id: updatedUser._id,
        accountType,
        name: updatedUser.name || updatedUser.staffName || updatedUser.adminName || "User",
        email: updatedUser.email,
        phoneNo: updatedUser.phoneNo || updatedUser.mobile || "",
        address: updatedUser.address || "",
        bio: updatedUser.bio || "",
        role: {
          roleName: updatedUser.role?.roleName || (accountType === "admin" ? "ADMIN" : "STAFF"),
          permissions: updatedUser.role?.permissions || {},
        },
      },
    },
  });
});
