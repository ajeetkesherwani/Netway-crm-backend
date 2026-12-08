const express = require("express");
const router = express.Router();

const {
  adminAuthenticate,
} = require("../../controllers/admin/auth/adminAuthenticate");

const {
  createPackage,
} = require("../../controllers/admin/Package/createPackage");

const {
  getPackages
} = require("../../controllers/admin/Package/getPackages");

const {
  getPackagesDetails
} = require("../../controllers/admin/Package/getPackagesDetails");

const {
  updatePackage
} = require("../../controllers/admin/Package/updatePackage");

const {
  deletePackage
} = require("../../controllers/admin/Package/deletePackage");

const {
  getIptvPackages
} = require("../../controllers/admin/Package/getIpTvPackageList");

const { 
  getOttPackageList 
} = require("../../controllers/admin/Package/getOttPackageList");

const { 
  getPackagesByRole 
} = require("../../controllers/admin/Package/getPackageByRole");
const { authorize } = require("../../middlewares/authorize");
const {
  getBillingTypes,
  createBillingType,
  updateBillingType,
  deleteBillingType,
} = require("../../controllers/admin/Package/billingTypeController");

const authorizeStaffPermission = (action) => (req, res, next) => {
  if (req.user?.role === "Admin") return next();
  return authorize("package", action)(req, res, next);
};

router.get("/list", adminAuthenticate, getPackages);
router.get("/billing-types", adminAuthenticate, authorizeStaffPermission("BillingTypeList"), getBillingTypes);
router.post("/billing-types", adminAuthenticate, authorizeStaffPermission("BillingTypeCreate"), createBillingType);
router.patch("/billing-types/:id", adminAuthenticate, authorizeStaffPermission("BillingTypeEdit"), updateBillingType);
router.delete("/billing-types/:id", adminAuthenticate, authorizeStaffPermission("BillingTypeDelete"), deleteBillingType);
router.get("/iptv-packages/list", getIptvPackages);
router.post("/create", adminAuthenticate, authorizeStaffPermission("Create"), createPackage);
router.get("/:id", adminAuthenticate, getPackagesDetails);
router.patch("/update/:packageId", adminAuthenticate, authorizeStaffPermission("Edit"), updatePackage);
router.delete("/delete/:packageId", adminAuthenticate, authorizeStaffPermission("Delete"), deletePackage);
router.get("/ott-package/list", getOttPackageList);
router.get("/packageList/byRole", adminAuthenticate, getPackagesByRole);

module.exports = router;



