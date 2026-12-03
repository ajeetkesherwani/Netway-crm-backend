const Ticket = require("../../../models/ticket");
const Retailer = require("../../../models/retailer");
const Lco = require("../../../models/lco");
const Staff = require("../../../models/Staff");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const { successResponse } = require("../../../utils/responseHandler");
const logTicketActivity = require("../../../utils/logTicketActivity");
const { sendTemplateSMS } = require("../../../utils/smsService");
const { sendWhatsappNotification } = require("../../../services/whatsappService");
const { createLog } = require("../../../utils/userLogActivity");

exports.updateTicket = catchAsync(async (req, res, next) => {
  const { ticketId } = req.params;
  if (!ticketId) return next(new AppError("ticketId is required", 400));

  console.log("Request Body:", req.body);
  const {
    category,
    severity,
    isChargeable,
    price,
    callDescription,
    assignToId,
    status,
    serverType,
  } = req.body;

  try{

    const ticket = await Ticket.findById(ticketId)
      .populate("userId", "generalInformation.name generalInformation.phone generalInformation.username generalInformation.address generalInformation.state generalInformation.pincode addressDetails.installationAddress")
      .populate("createdById", "name phoneNo"); // Populate user details for SMS
      
    if (!ticket) return next(new AppError("Ticket not found", 404));
  
    const userRole = req.user.role; // "Admin" | "Reseller" | "Lco"
    const updaterId = req.user._id;
    const previousTicket = {
      status: ticket.status,
      severity: ticket.severity,
      isChargeable: ticket.isChargeable,
      price: ticket.price,
      callDescription: ticket.callDescription,
      assignToId: ticket.assignToId?._id || ticket.assignToId,
      serverType: ticket.serverType,
    };
    const assignToModel = 'Staff'; // Default, may change based on role
    const fileI = req.files && req.files['fileI'] ? req.files['fileI'][0].path : ticket.fileI;
    const fileII = req.files && req.files['fileII'] ? req.files['fileII'][0].path : ticket.fileII;
    const fileIII = req.files && req.files['fileIII'] ? req.files['fileIII'][0].path : ticket.fileIII;
  
  
  
    let finalAssignToId = ticket.assignToId;
    let finalAssignToModel = 'Staff';
    let emp;
  
    // ✅ Role-based reassignment logic (same as create)
    if (assignToId && assignToModel) {
      if (userRole === "Admin") {
        if (assignToModel !== "Staff") {
          return next(new AppError("Admin can assign only to Staff", 403));
        }
        finalAssignToId = assignToId;
        finalAssignToModel = "Staff";
  
        emp = await Staff.findById(assignToId).select("name phoneNo");
        console.log("Admin assigning to Staff:", emp);
        if (!emp) {
          return next(new AppError("Staff member not found", 404));
        }
      }
  
      else if (userRole === "Reseller") {
        const reseller = await Retailer.findById(updaterId);
        if (!reseller) return next(new AppError("Reseller not found", 404));
  
        emp = reseller.employeeAssociation.id(assignToId);
        if (!emp) {
          return next(
            new AppError("You can assign tickets only to your own employees", 403)
          );
        }
  
        finalAssignToId = emp._id;
        finalAssignToModel = "Employee";
      }
  
      else if (userRole === "Lco") {
        const lco = await Lco.findById(updaterId);
        if (!lco) return next(new AppError("LCO not found", 404));
  
        emp = lco.employeeAssociation.id(assignToId);
        if (!emp) {
          return next(
            new AppError("You can assign tickets only to your own employees", 403)
          );
        }
  
        finalAssignToId = emp._id;
        finalAssignToModel = emp.type;
      }
  
      else {
        return next(new AppError("Unauthorized role to assign tickets", 403));
      }
    }
  
    console.log("Final Assignment:", finalAssignToId, finalAssignToModel);
    console.log("Files:", { fileI, fileII, fileIII });
    console.log("emp data", emp);
  
  
    // ✅ Update all editable fields
    ticket.category = category || ticket.category;
    ticket.severity = severity || ticket.severity;
    // ticket.callSource = callSource || ticket.callSource;
    ticket.fileI = fileI || ticket.fileI;
    ticket.fileII = fileII || ticket.fileII;
    ticket.fileIII = fileIII || ticket.fileIII;
    ticket.isChargeable = typeof isChargeable === "boolean" ? isChargeable : ticket.isChargeable;
    ticket.price = price || ticket.price;
    ticket.callDescription = callDescription || ticket.callDescription;
    if (serverType !== undefined) {
      ticket.serverType = serverType || null;
    }
    ticket.assignToId = finalAssignToId;
    ticket.assignToModel = finalAssignToModel;
    
    // ✅ Auto-update status if a staff member is assigned
    if (assignToId) {
      ticket.status = ticket.status === "Assigned" ? "Reassigned" : "Assigned";
    }
    
    if (status) ticket.status = status;
    if (ticket.status === "Closed") {
      if (previousTicket.status !== "Closed" || !ticket.closedAt) {
        ticket.closedAt = new Date();
      }
    } else {
      ticket.closedAt = null;
    }

  
    // Track who last modified the ticket
    ticket.lastModifiedBy = updaterId;
    ticket.lastModifiedByType = userRole;
  
    await ticket.save();
  
    await createLog({
      userId: ticket.userId?._id || ticket.userId,
      type: assignToId ? "Ticket Reassigned" : "Ticket Updated",
      description: `Ticket ${ticket.ticketNumber} ${assignToId ? "reassigned" : "updated"} for ${ticket.userId?.generalInformation?.name || "customer"}`,
      details: {
        ticketId: ticket._id,
        ticketNumber: ticket.ticketNumber,
        customerName: ticket.userId?.generalInformation?.name,
        updatedById: updaterId,
        updatedByRole: userRole,
        before: previousTicket,
        after: {
          status: ticket.status,
          severity: ticket.severity,
          isChargeable: ticket.isChargeable,
          price: ticket.price,
          callDescription: ticket.callDescription,
          assignToId: ticket.assignToId,
          assignToModel: ticket.assignToModel,
          serverType: ticket.serverType,
        },
      },
      addedBy: { id: updaterId, role: userRole },
      ip: req.ip || req.headers["x-forwarded-for"],
      module: "ticket",
      targetType: "ticket",
      targetId: ticket._id,
      targetName: ticket.ticketNumber,
    });

    // ✅ Log ticket activity
    await logTicketActivity({
      ticketId,
      activityType: assignToId ? 2 : 1, // 1 = status update, 2 = reassignment
      performedBy: updaterId,
    });
  
    console.log("Ticket updated, now sending SMS if assigned to engineer...");
    console.log("Ticket details for SMS:", {
      ticketNumber: ticket.ticketNumber,
      userId: ticket.userId,
      callDescription: ticket.callDescription,
    });
    
    // ✅ Send WhatsApp notification to Engineer
    const engPhone = emp ? (emp.phoneNo || emp.mobile || emp.mobileNo) : null;

    if (emp && engPhone) {
      const clientId = ticket.userId?.generalInformation?.username || ticket.userId?.generalInformation?.UserId || "N/A";
      const clientName = ticket.userId?.generalInformation?.name || "N/A";
      const ticketNo = ticket.ticketNumber || "N/A";
      const clientMobile = ticket.userId?.generalInformation?.phone || "N/A";
      const clientAddress = ticket.address || ticket.userId?.addressDetails?.installationAddress?.addressine1 || ticket.userId?.generalInformation?.address || "N/A";
      
      const state = ticket.userId?.addressDetails?.installationAddress?.state || ticket.userId?.generalInformation?.state || "N/A";
      const pincode = ticket.userId?.addressDetails?.installationAddress?.pincode || ticket.userId?.generalInformation?.pincode || "N/A";
      const detail = ticket.callDescription ? `${ticket.callDescription}, State: ${state}, Pincode: ${pincode}` : `State: ${state}, Pincode: ${pincode}`;

      await sendTemplateSMS(
        engPhone,
        "A_complaint_assigned_to_Engineer",
        { 
          engineerName: emp.employeeName || emp.name || "Engineer",
          clientId: clientId,
          clientName: clientName,
          ticketNo: ticketNo,
          mobile: clientMobile,
          address: clientAddress,
          detail: detail,
        }
      ).catch(err => console.error("SMS failed:", err.message));
    }

    if (assignToId && engPhone) {
      const clientId = ticket.userId?.generalInformation?.username || ticket.userId?.generalInformation?.UserId || "N/A";
      const clientName = ticket.userId?.generalInformation?.name || "N/A";
      const ticketNo = ticket.ticketNumber || "N/A";
      const clientMobile = ticket.userId?.generalInformation?.phone || "N/A";
      const clientAddress = ticket.address || ticket.userId?.addressDetails?.installationAddress?.addressine1 || ticket.userId?.generalInformation?.address || "N/A";
      
      const state = ticket.userId?.addressDetails?.installationAddress?.state || ticket.userId?.generalInformation?.state || "N/A";
      const pincode = ticket.userId?.addressDetails?.installationAddress?.pincode || ticket.userId?.generalInformation?.pincode || "N/A";
      const detail = ticket.callDescription ? `${ticket.callDescription}, State: ${state}, Pincode: ${pincode}` : `State: ${state}, Pincode: ${pincode}`;
      
      sendWhatsappNotification(
        String(engPhone), 
        "assign_complaint_engg1", 
        [String(clientId), String(clientName), String(ticketNo), String(clientMobile), String(clientAddress), String(detail)]
      ).catch(err => console.error("[WhatsApp] Notification failed for Engineer assignment:", err.message));
    }
  
    // ✅ Return populated ticket
    const populatedTicket = await Ticket.findById(ticket._id)
      .populate("category")
      .populate({
        path: "assignToId",
        select: "name email type employeeUserName",
      })
      .populate({
        path: "createdById",
        select: "resellerName email phoneNo",
      })
      .populate({
        path: "lastModifiedBy",
        select: "name email phoneNo",
      });
  
    return successResponse(res, "Ticket updated successfully", populatedTicket);
  }catch (error) {
    console.error("Error updating ticket:", error);
    return next(new AppError("Failed to update ticket", 500));
  }
});
