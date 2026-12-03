const express = require("express");
const router = express.Router();
// const subZoneRoutes = require("./admin/subZoneRoutes");

// Route modules
router.use("/auth", require("./admin/authRoutes"));
router.use("/monitoring", require("./admin/monitoringRoutes"));
router.use("/cms", require("./admin/cmsRoutes"));
router.use("/package", require("./admin/packageRoutes"));
router.use("/role", require("./admin/roleRoutes"));
router.use("/user", require("./admin/userRoutes"));
router.use("/webUser", require("./admin/webUserRoutes"));
router.use("/payment", require("./admin/paymentRoutes"));
router.use("/staff", require("./admin/staffRoutes"));
router.use("/retailer", require("./admin/retialerRoutes"));
router.use("/lco", require("./admin/lcoRoutes"));
router.use("/assignPackage", require("./admin/assignPackageRoutes"));
router.use("/ticket", require("./admin/ticketRoutes"));
router.use("/priceBook", require("./admin/priceBookRoutes"));
router.use("/resellerWallet", require("./admin/resellerWalletRoutes"));
router.use("/lcoWallet", require("./admin/lcoWalletRoutes"));
router.use("/ticketAssign", require("./admin/ticketAssignRoutes"));
router.use("/zone", require("./admin/ZoneRoutes"));
router.use("/subZone", require("./admin/subZoneRoutes"));
router.use("/category", require("./admin/categoryRoutes"));
router.use("/common", require("./admin/commonRoutes"));
router.use("/third-party-api", require("./admin/thirdPartyApiRoutes"));
router.use("/ticketReply", require("./admin/ticketReplyRoutes"));
router.use("/timeLine", require("./admin/timeLineRoutes"));
router.use("/resellerConfig", require("./admin/resellerConfigRoutes"));

router.use("/purchasedPlan", require("./admin/purchasedPlanRoutes"));
router.use("/subscriberReport", require("./admin/subscriberReportRoutes"));
router.use("/franchiseeReport", require("./admin/franchiseeReportRoutes"));
router.use("/misReport", require("./admin/misReportRoutes"));
router.use("/revenueReport", require("./admin/revenueReportRoutes"));
router.use("/userManage", require("./admin/userManageRoutes"));
router.use("/dashboard", require("./admin/dashboardRoutes"));
router.use("/hardware", require("./admin/hardwareRoutes"));
router.use("/hardwareType", require("./admin/hardwareTypeRoutes"));
router.use("/ticketReport", require("./admin/ticketReportRoutes"));
router.use("/resellerWise", require("./admin/resllerWiseDashboardRoutes"));
router.use("/lcoWise", require("./admin/lcoWiseDashboardRoutes"));
router.use("/ticketReplyOption", require("./admin/ticketReplyOptionRoutes"));
router.use("/ticketResolution", require("./admin/ticketResolutionRoutes"));
// router.use("/connectionRequest", require("./admin/connectionRequestRoutes"));
router.use("/connectRequest", require("./admin/connectRequestRoutes"));
router.use("/userPackage", require("./admin/userPackageRoute"));

router.use("/website", require("./website/MailRoutes"));

router.use("/ipacct", require("./admin/ipacctRoutes"));
router.use("/pool", require("./admin/poolRoutes"));
router.use("/server", require("./admin/serverRoutes"));
router.use("/banner", require("./admin/bannerRoutes"));
router.use("/stockCategory", require("./admin/stockCategoryRoutes"));
router.use("/attendance", require("./admin/attendanceRoutes"));
router.use("/expensesCategory", require("./admin/expensesCategoryRoutes"));
router.use("/expense", require("./admin/expenseRoutes"));
router.use("/lead", require("./admin/leadRoutes"));
router.use("/leadStage", require("./admin/leadStageRoutes"));
router.use("/stockProductCategory", require("./admin/stockProductCategoryRoutes"));
router.use("/paymentmode", require("./admin/paymentmodesectionRoutes"));

module.exports = router;
