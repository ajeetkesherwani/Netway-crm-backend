const Ticket = require("../../../models/ticket");
const TicketReply = require("../../../models/ticketReply");
const TicketTimeline = require("../../../models/ticketHistoryTimeline");
const Admin = require("../../../models/admin");
const Retailer = require("../../../models/retailer");
const Lco = require("../../../models/lco");
const Staff = require("../../../models/Staff");
const User = require("../../../models/user");
const Zone = require("../../../models/zone");
const SubZone = require("../../../models/subZone");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const { successResponse } = require("../../../utils/responseHandler");

const creatorModels = {
  Admin,
  Reseller: Retailer,
  Lco,
  Staff,
  User,
};

const creatorSelect = {
  Admin: "name",
  Reseller: "resellerName",
  Lco: "lcoName",
  Staff: "staffName name",
  User: "generalInformation.name",
};

// exports.getTicketDetails = catchAsync(async (req, res, next) => {

//     const { ticketId } = req.params;
//     if (!ticketId) return next(new AppError("ticketId is required", 404));

//     const ticket = await Ticket.findById(ticketId).populate([
//         { path: "userId", select: "generalInformation.name generalInformation.email generalInformation.phone generalInformation.address isActive walletBalance" },
//         // { path: "assignToId", select: "name email phoneNo staffName" },
//         { path: "category", select: "name" },
//         { path: "createdById", select: "name" }
//     ]);

//     ticket.map(t => {
//         if (t.assignToModel === "Staff") {
//             return t.populate({ path: "assignToId", select: "name email phoneNo staffName" });
//         }
//         else if (t.assignToModel === "Reseller") {
//             return t.populate({ path: "assignToId", select: "name generalInformation.email generalInformation.phone" });
//         }
//         else if (t.assignToModel === "Lco") {
//             return t.populate({ path: "assignToId", select: "name generalInformation.email generalInformation.phone" });
//         }
//         else {
//             return t;
//         }
//     });
//     const ticketReplies = await TicketReply.find({ ticket: ticketId })
//         .populate("createdById","name")
//         .select("description createdAt createdBy");

//     const ticketTimeline = await TicketTimeline.find({ ticketId: ticketId })
//     .populate('activities.performedBy',"name");

//     if (!ticket) return next(new AppError("ticket not found", 404));

//     successResponse(res, "ticket Details found successfully", { ticket, replies: ticketReplies, timeline: ticketTimeline });

// });

exports.getTicketDetails = catchAsync(async (req, res, next) => {
  const { ticketId } = req.params;
  if (!ticketId) return next(new AppError("ticketId is required", 404));

  let ticket = await Ticket.findById(ticketId).populate([
    {
      path: "userId",
      select:
        "generalInformation.name generalInformation.username generalInformation.UserId generalInformation.email generalInformation.phone generalInformation.address addressDetails.billingAddress addressDetails.installationAddress addressDetails.area addressDetails.subZone isActive walletBalance",
      populate: [
        { path: "addressDetails.area", model: Zone, select: "zoneName" },
        { path: "addressDetails.subZone", model: SubZone, select: "name" },
      ],
    },
    { path: "category", select: "name" },
    { path: "resolution", select: "name" },
    { path: "zoneId", model: Zone, select: "zoneName" },
    { path: "subZoneId", model: SubZone, select: "name" },
  ]);

  if (!ticket) return next(new AppError("ticket not found", 404));


  // -----------------------------
  // ✅ Dynamic populate works HERE
  // -----------------------------
  if (ticket.assignToId && ticket.assignToModel) {
    let select = "";

    if (ticket.assignToModel === "Staff") {
      select = "name email phoneNo staffName";
    } else if (ticket.assignToModel === "Reseller" || ticket.assignToModel === "Lco") {
      select = "name generalInformation.email generalInformation.phone";
    } else if (ticket.assignToModel === "User") {
      select = "generalInformation.name generalInformation.email generalInformation.phone";
    } else {
      select = "name"; // fallback
    }

    await ticket.populate({ path: "assignToId", select });
  }

  const ticketReplies = await TicketReply.find({ ticket: ticketId })
    .populate("createdById", "name")
    .select("description createdAt createdBy");

  const ticketTimeline = await TicketTimeline.find({ ticketId })
    .populate("activities.performedBy", "name");

  const creatorModel = creatorModels[ticket.createdByType];
  if (ticket.createdById && creatorModel) {
    await ticket.populate({
      path: "createdById",
      model: creatorModel,
      select: creatorSelect[ticket.createdByType],
    });
  }

  const creator = ticket.createdById;
  const createdByName =
    ticket.createdByType === "Admin"
      ? creator?.name
      : ticket.createdByType === "Reseller"
        ? creator?.resellerName
        : ticket.createdByType === "Lco"
          ? creator?.lcoName
          : ticket.createdByType === "Staff"
            ? creator?.staffName || creator?.name
            : ticket.createdByType === "User"
              ? creator?.generalInformation?.name
              : null;
  const ticketData = ticket.toObject();
  ticketData.createdByName = createdByName || "N/A";

  successResponse(res, "ticket Details found successfully", {
    ticket: ticketData,
    replies: ticketReplies,
    timeline: ticketTimeline,
  });
});
