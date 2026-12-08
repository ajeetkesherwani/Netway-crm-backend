const Package = require("../../../models/package");
const AssignedPackage = require("../../../models/assignPackage");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const { successResponse } = require("../../../utils/responseHandler");

exports.getPackagesByRole = catchAsync(async (req, res, next) => {
  const creator = req.user;
  let { targetRole, targetId } = req.query;

  // default → logged-in user
  if (!targetRole || targetRole === "undefined" || targetRole.trim() === "") {
    targetRole = creator.role; // Admin / Reseller / Lco
    targetId = creator._id;
  }

  let finalPackages = [];

  // ─────────────────────────────
  // ADMIN
  // ─────────────────────────────
  if ((creator.role === "Admin" || creator.role === "admin" || creator.role === "ADMIN")) {

    // Admin → Self
    if ((targetRole === "Admin" || targetRole === "admin" || targetRole === "ADMIN") || (targetRole === "Self" || targetRole === "self")) {
      const packages = await Package.find({ status: "active" })
        .populate("billingTypeId", "name")
        .sort({ createdAt: -1 });

      finalPackages = packages.map(p => ({
        _id: p._id,
        name: p.name,
        basePrice: p.basePrice || 0,
        price: p.offerPrice || p.basePrice || 0,
        offerPrice: p.offerPrice || 0,
        status: p.status,
        billingTypeId: p.billingTypeId || null,
      }));

      return successResponse(res, "Packages fetched", { packages: finalPackages });
    }

    // Admin → Reseller
    if ((targetRole === "Reseller" || targetRole === "reseller" || targetRole === "retailer" || targetRole === "Retailer")) {
      if (!targetId) return next(new AppError("targetId is required for Reseller", 400));

      const assigned = await AssignedPackage.find({
        assignTo: "Reseller",
        assignToId: targetId
      }).populate({
        path: "packages.packageId",
        select: "billingTypeId",
        populate: { path: "billingTypeId", select: "name" },
      });

      finalPackages = assigned.flatMap(ap =>
        (ap.packages || []).map(p => ({
          _id: p.packageId,
          name: p.name,
          basePrice: p.basePrice || 0,
          price: p.price || p.basePrice || 0,
          offerPrice: p.offerPrice || 0,
          status: p.status,
          billingTypeId: p.packageId?.billingTypeId || null,
        }))
      );

      return successResponse(res, "Packages fetched", { packages: finalPackages });
    }

    // Admin → LCO
    if ((targetRole === "Lco" || targetRole === "lco")) {
      if (!targetId) return next(new AppError("targetId is required for LCO", 400));

      const assigned = await AssignedPackage.find({
        assignTo: "Lco",
        assignToId: targetId
      }).populate({
        path: "packages.packageId",
        select: "billingTypeId",
        populate: { path: "billingTypeId", select: "name" },
      });

      finalPackages = assigned.flatMap(ap =>
        (ap.packages || []).map(p => ({
          _id: p.packageId,
          name: p.name,
          basePrice: p.basePrice || 0,
          price: p.price || p.basePrice || 0,
          offerPrice: p.offerPrice || 0,
          status: p.status,
          billingTypeId: p.packageId?.billingTypeId || null,
        }))
      );

      return successResponse(res, "Packages fetched", { packages: finalPackages });
    }
  }

  // ─────────────────────────────
  // RESELLER → LCO
  // ─────────────────────────────
  if ((creator.role === "Reseller" || creator.role === "reseller" || creator.role === "retailer" || creator.role === "Retailer") && (targetRole === "Lco" || targetRole === "lco")) {
    if (!targetId) return next(new AppError("targetId is required for LCO", 400));

    const assigned = await AssignedPackage.find({
      assignTo: "Lco",
      assignToId: targetId
    }).populate({
      path: "packages.packageId",
      select: "billingTypeId",
      populate: { path: "billingTypeId", select: "name" },
    });

    finalPackages = assigned.flatMap(ap =>
      (ap.packages || []).map(p => ({
        _id: p.packageId,
        name: p.name,
        basePrice: p.basePrice || 0,
        price: p.price || p.basePrice || 0,
        offerPrice: p.offerPrice || 0,
        status: p.status,
        billingTypeId: p.packageId?.billingTypeId || null,
      }))
    );

    return successResponse(res, "Packages fetched", { packages: finalPackages });
  }

  // ─────────────────────────────
  // LCO → SELF
  // ─────────────────────────────
  if ((creator.role === "Lco" || creator.role === "lco") && (targetRole === "Self" || targetRole === "self")) {
    const assigned = await AssignedPackage.find({
      assignTo: "Lco",
      assignToId: creator._id
    }).populate({
      path: "packages.packageId",
      select: "billingTypeId",
      populate: { path: "billingTypeId", select: "name" },
    });

    finalPackages = assigned.flatMap(ap =>
      (ap.packages || []).map(p => ({
        _id: p.packageId,
        name: p.name,
        basePrice: p.basePrice || 0,
        price: p.price || p.basePrice || 0,
        offerPrice: p.offerPrice || 0,
        status: p.status,
        billingTypeId: p.packageId?.billingTypeId || null,
      }))
    );

    return successResponse(res, "Packages fetched", { packages: finalPackages });
  }

  return next(new AppError("Not allowed to fetch packages for this role", 403));
});
