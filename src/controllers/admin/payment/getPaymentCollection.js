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
    Math.max(Number.parseInt(req.query.limit, 10) || 15, 1),
    100
  );
  const search = String(req.query.search || "").trim();
  const userFilter = { walletBalance: { $lt: 0 } };

  if (search) {
    const searchRegex = { $regex: escapeRegex(search), $options: "i" };
    userFilter.$or = [
      { "generalInformation.UserId": searchRegex },
      { "generalInformation.username": searchRegex },
      { "generalInformation.name": searchRegex },
      { "generalInformation.phone": searchRegex },
    ];
  }

  const [users, total] = await Promise.all([
    User.find(userFilter)
      .select(
        "generalInformation.UserId generalInformation.username generalInformation.name generalInformation.phone addressDetails walletBalance"
      )
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.countDocuments(userFilter),
  ]);
  const userIds = users.map((user) => user._id);

  const invoices = userIds.length
    ? await Invoice.find({
        userId: { $in: userIds },
        paymentStatus: { $in: ["Unpaid", "Partial", "Pending"] },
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
    currentPage: page,
    totalPages: Math.ceil(total / limit),
  });
});
