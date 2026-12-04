const express = require("express");

const {
    adminAuthenticate
} = require("../../controllers/admin/auth/adminAuthenticate");

const {
    createPurchasedPlan
} = require("../../controllers/admin/purchasedPlan/createPurchasedPlan");


const {
    getPurchasedPlanList
} = require("../../controllers/admin/purchasedPlan/getPurchasedPlanList");

const {
    updatePurchasedPlan
} = require("../../controllers/admin/purchasedPlan/updatePurchasedPlan");

const {
    deletePurchasedPlan
} = require("../../controllers/admin/purchasedPlan/deletePurchasedPlan");

const { 
    renewPurchasedPlan 
} = require("../../controllers/admin/purchasedPlan/renewPurchasedPlan.JS");

const { 
    refundPurchasedPlan 
} = require("../../controllers/admin/purchasedPlan/refundPlan");

const {
    getRefundHistory
} = require("../../controllers/admin/purchasedPlan/getRefundHistory");

const router = express.Router();
const { authorize } = require("../../middlewares/authorize");

const authorizeStaffPermission = (action) => (req, res, next) => {
  if (req.user?.role === "Admin") return next();
  return authorize("customer", action)(req, res, next);
};

router.post("/create", adminAuthenticate, authorizeStaffPermission("PurchasedNewPackage"), createPurchasedPlan);
router.get("/list", adminAuthenticate, getPurchasedPlanList);
router.patch("/update/:id", adminAuthenticate, authorizeStaffPermission("PurchasedNewPackage"), updatePurchasedPlan);
router.delete("/delete/:id", adminAuthenticate, authorizeStaffPermission("RefundPackage"), deletePurchasedPlan);

router.post("/renew/:id", adminAuthenticate, authorizeStaffPermission("RenewPackage"), renewPurchasedPlan);
router.post("/refund/:planId", adminAuthenticate, authorizeStaffPermission("RefundPackage"), refundPurchasedPlan);
router.get("/refund-history", adminAuthenticate, getRefundHistory);

module.exports = router;