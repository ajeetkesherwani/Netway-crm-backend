const User = require("../../../models/user");
const Invoice = require("../../../models/invoice");
const Admin = require("../../../models/admin");
const Retailer = require("../../../models/retailer");
const Lco = require("../../../models/lco");
const Staff = require("../../../models/Staff");
const catchAsync = require("../../../utils/catchAsync");
const { successResponse } = require("../../../utils/responseHandler");

const creatorModels = {
  Admin: { Model: Admin, select: "name adminName" },
  Reseller: { Model: Retailer, select: "resellerName name" },
  Retailer: { Model: Retailer, select: "resellerName name" },
  Lco: { Model: Lco, select: "lcoName name" },
  Staff: { Model: Staff, select: "name staffName" },
  User: { Model: User, select: "generalInformation.name" },
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getCreatorName = (creator, type) => {
  if (!creator) return "";
  if (type === "User") return creator.generalInformation?.name || "";
  return (
    creator.name ||
    creator.adminName ||
    creator.resellerName ||
    creator.lcoName ||
    creator.staffName ||
    ""
  );
};

const formatAddress = (user) => {
  const addressDetails = user.addressDetails || {};
  const address =
    addressDetails.permanentAddress ||
    addressDetails.billingAddress ||
    addressDetails.installationAddress ||
    {};

  return [
    address.addressine1,
    address.addressine2,
    address.city,
    address.state,
    address.pincode,
  ]
    .filter(Boolean)
    .join(", ");
};

exports.getPaymentCollection = catchAsync(async (req, res) => {
  const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(
    Math.max(Number.parseInt(req.query.limit, 10) || 20, 1),
    100
  );
  const search = String(req.query.search || "").trim();
  const name = String(req.query.name || "").trim();
  const userFilter = { walletBalance: { $lt: 0 } };
  const searchFilters = [search, name].filter(Boolean).map((value) => {
    const searchRegex = { $regex: escapeRegex(value), $options: "i" };
    return {
      $or: [
        { "generalInformation.UserId": searchRegex },
        { "generalInformation.username": searchRegex },
        { "generalInformation.name": searchRegex },
        { "generalInformation.phone": searchRegex },
        { "generalInformation.email": searchRegex },
      ],
    };
  });

  if (searchFilters.length === 1) {
    Object.assign(userFilter, searchFilters[0]);
  } else if (searchFilters.length > 1) {
    userFilter.$and = searchFilters;
  }
  if (req.query.area) userFilter["addressDetails.area"] = req.query.area;
  if (req.query.zone) userFilter["addressDetails.subZone"] = req.query.zone;
  if (req.query.reseller) {
    userFilter["generalInformation.createdFor.id"] = req.query.reseller;
    userFilter["generalInformation.createdFor.type"] = {
      $in: ["Retailer", "Reseller"],
    };
  }
  if (req.query.lco) {
    userFilter["generalInformation.createdFor.id"] = req.query.lco;
    userFilter["generalInformation.createdFor.type"] = "Lco";
  }
  if (req.query.status) {
    const statusMap = {
      active: "active",
      inactive: "Inactive",
      suspended: "Suspend",
    };
    userFilter.status =
      statusMap[String(req.query.status).toLowerCase()] || req.query.status;
  }

  const invoiceFilter = {
    paymentStatus: { $in: ["Unpaid", "Partial", "Pending"] },
  };
  const invoiceFiltersApplied = Boolean(
    req.query.fromDate || req.query.toDate || req.query.createdBy
  );
  if (req.query.fromDate || req.query.toDate) {
    invoiceFilter.createdAt = {};
    if (req.query.fromDate) {
      invoiceFilter.createdAt.$gte = new Date(req.query.fromDate);
    }
    if (req.query.toDate) {
      const endOfDay = new Date(req.query.toDate);
      endOfDay.setHours(23, 59, 59, 999);
      invoiceFilter.createdAt.$lte = endOfDay;
    }
  }
  if (req.query.createdBy) invoiceFilter.addedById = req.query.createdBy;

  if (invoiceFiltersApplied) {
    const matchingUserIds = await Invoice.distinct("userId", invoiceFilter);
    userFilter._id = { $in: matchingUserIds };
  }

  const [users, summary] = await Promise.all([
    User.find(userFilter)
      .select(
        "generalInformation.UserId generalInformation.username generalInformation.name generalInformation.phone addressDetails walletBalance"
      )
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.aggregate([
      { $match: userFilter },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          amount: {
            $sum: { $multiply: [-1, "$walletBalance"] },
          },
        },
      },
    ]),
  ]);
  const total = summary[0]?.count || 0;
  const totalAmount = summary[0]?.amount || 0;
  const userIds = users.map((user) => user._id);

  const invoices = userIds.length
    ? await Invoice.find({
        ...invoiceFilter,
        userId: { $in: userIds },
      })
        .select(
          "userId invoiceNumber createdAt addedById addedByType"
        )
        .sort({ createdAt: -1 })
        .lean()
    : [];
  const invoiceByUserId = new Map();
  const creatorIdsByType = new Map();

  for (const invoice of invoices) {
    const userId = String(invoice.userId);
    if (!invoiceByUserId.has(userId)) invoiceByUserId.set(userId, invoice);

    const creatorType = invoice.addedByType;
    if (!invoice.addedById || !creatorModels[creatorType]) continue;
    const creatorIds = creatorIdsByType.get(creatorType) || [];
    creatorIds.push(invoice.addedById);
    creatorIdsByType.set(creatorType, creatorIds);
  }

  const creatorNames = new Map();
  await Promise.all(
    Array.from(creatorIdsByType.entries()).map(async ([type, ids]) => {
      const { Model, select } = creatorModels[type];
      const creators = await Model.find({ _id: { $in: ids } })
        .select(select)
        .lean();
      for (const creator of creators) {
        creatorNames.set(`${type}:${creator._id}`, getCreatorName(creator, type));
      }
    })
  );

  const items = users.map((user) => {
    const invoice = invoiceByUserId.get(String(user._id));
    const creatorKey = invoice?.addedById
      ? `${invoice.addedByType}:${invoice.addedById}`
      : "";

    return {
      _id: user._id,
      userId: user.generalInformation?.UserId || "",
      username: user.generalInformation?.username || "",
      name: user.generalInformation?.name || "",
      phone: user.generalInformation?.phone || "",
      address: formatAddress(user),
      walletBalance: Number(user.walletBalance || 0),
      balanceAmount: Math.abs(Number(user.walletBalance || 0)),
      invoiceNumber: invoice?.invoiceNumber || "",
      invoiceDate: invoice?.createdAt || null,
      dueDate: invoice?.createdAt || null,
      addedByName: creatorNames.get(creatorKey) || invoice?.addedByType || "",
      addedByType: invoice?.addedByType || "",
    };
  });

  return successResponse(res, "Payment collection list fetched successfully", {
    items,
    total,
    totalAmount,
    currentPage: page,
    totalPages: Math.ceil(total / limit),
  });
});
