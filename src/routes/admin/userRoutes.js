const express = require("express");
const router = express.Router();
const {
  adminAuthenticate,
} = require("../../controllers/admin/auth/adminAuthenticate");

const fileUploader = require("../../middlewares/fileUploader");
const { createUser } = require("../../controllers/admin/user/CreateUser");

const { getUserList } = require("../../controllers/admin/user/getUser");

const {
  getUserDetails,
} = require("../../controllers/admin/user/getUserDetails");

const { updateUser } = require("../../controllers/admin/user/updateUser");

const { deleteUser } = require("../../controllers/admin/user/deleteUser");
const { getUserActivityLog } = require("../../controllers/admin/userActivityLog/getUserActivityLog");

const {
  getZiggtvDetails,
  cancelZiggtvPackage,
} = require("../../controllers/admin/user/ziggtvControllers");

const {
  getPlayboxDetails,
} = require("../../controllers/admin/user/playboxControllers");

const {
  getUserFullDetails,
} = require("../../controllers/admin/user/userProfileDetails");
const { getUserLedger } = require("../../controllers/admin/user/getUserLedger");

const {
  getPurchasedPlanList,
} = require("../../controllers/admin/user/purchedPlanList");

const {
  getCurrentPlan,
} = require("../../controllers/admin/useData/getUserCurrentPlan");

const {
  toggleAutoRecharge,
} = require("../../controllers/admin/user/autoRecharge");

const {
  addUserWalletPayment
} = require("../../controllers/admin/user/addPayment");

const {
  getPaymentReceiptDetails
} = require("../../controllers/admin/user/PaymentRecieptById");

const {
  renewPurchasedPlan
} = require("../../controllers/admin/user/renewPlanList");
const { authorize } = require("../../middlewares/authorize");

const authorizeStaffPermission = (action) => (req, res, next) => {
  const isStaff = req.user?.accountType === "staff" || req.user?.role === "Staff";
  if (!isStaff) return next();
  return authorize("customer", action)(req, res, next);
};

// router.post('/create', adminAuthenticate, fileUpload.array("documents", 10), createUser);
router.post(
  "/create",
  adminAuthenticate,
  authorizeStaffPermission("Create"),
  fileUploader("user_documents", [{ name: "documents", maxCount: 50 }]),
  createUser
);

router.get("/list", adminAuthenticate, authorizeStaffPermission("Listing"), getUserList);
router.get("/activity/:userId", adminAuthenticate, getUserActivityLog);
router.get("/:id", adminAuthenticate, authorizeStaffPermission("View"), getUserDetails);
router.get("/fullDetails/:userId", adminAuthenticate, getUserFullDetails);
router.get("/ledger/:userId", adminAuthenticate, getUserLedger);
router.patch(
  "/update/:userId",
  adminAuthenticate,
  authorizeStaffPermission("Edit"),
  fileUploader("user_documents", [{ name: "documents", maxCount: 50 }]),
  updateUser
);
router.delete("/delete/:userId", adminAuthenticate, authorizeStaffPermission("Delete"), deleteUser);
router.get("/currentPlan/:userId", adminAuthenticate, getCurrentPlan);
router.get("/purchedPlan/list/:userId", adminAuthenticate, getPurchasedPlanList);
router.get("/renewPlan/list/:userId", adminAuthenticate, renewPurchasedPlan);
router.patch("/auto-recharge/:userId", adminAuthenticate, toggleAutoRecharge);
router.post(
  "/addPayment/:userId",
  adminAuthenticate,
  fileUploader("wallet_payments", [{ name: "imageProof", maxCount: 1 }]),
  addUserWalletPayment
);
router.get("/receipt/:userId/:receiptId", adminAuthenticate, getPaymentReceiptDetails);


// ZiggTv Routes
router.get("/ziggtv/details/:phone", adminAuthenticate, getZiggtvDetails);
router.post("/ziggtv/cancel", adminAuthenticate, cancelZiggtvPackage);

// PlayBox Routes
router.get("/playbox/details/:phone", adminAuthenticate, getPlayboxDetails);

module.exports = router;
