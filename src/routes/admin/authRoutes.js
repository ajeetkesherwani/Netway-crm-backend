const express = require("express");
const router = express.Router();

const { signup } = require("../../controllers/admin/auth/signup");
const { login } = require("../../controllers/admin/auth/login");
const { verifyOtp } = require("../../controllers/admin/auth/verifyOtp");
const {
  sendOtpForResetPassword,
} = require("../../controllers/admin/auth/sendOtpForResetPassword");
const {
  resetPasswordWithOtp,
} = require("../../controllers/admin/auth/resetPasswordWithOtp");
const {
  adminAuthenticate,
} = require("../../controllers/admin/auth/adminAuthenticate");

const {
  vendorAccountVerification,
} = require("../../controllers/admin/auth/vendorAccountVerification");
const { verifyToken } = require("../../controllers/admin/auth/verifyToken");
const { updateOwnProfile } = require("../../controllers/admin/auth/updateOwnProfile");


//=============== CRM Auth ==========================//
router.post("/login", login);
router.post("/verify-otp", verifyOtp);

//=============== CRM Auth ==========================//
router.post(
  "/vendorAccountVerification",
  adminAuthenticate,
  vendorAccountVerification
);
router.post("/signup", signup);
router.post("/forgotPassword", sendOtpForResetPassword);
router.post("/reset-password", resetPasswordWithOtp);
router.get("/verify", adminAuthenticate, verifyToken);
router.patch("/profile", adminAuthenticate, updateOwnProfile);
module.exports = router;
