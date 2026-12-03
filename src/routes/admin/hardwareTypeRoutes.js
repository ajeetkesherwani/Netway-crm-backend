const express = require("express");
const { adminAuthenticate } = require("../../controllers/admin/auth/adminAuthenticate");
const {
  createHardwareType,
  deleteHardwareType,
  getHardwareTypeById,
  getHardwareTypes,
  updateHardwareType,
} = require("../../controllers/admin/hardwareTypeController");

const router = express.Router();

router.use(adminAuthenticate);
router.get("/list", getHardwareTypes);
router.get("/list/:id", getHardwareTypeById);
router.post("/create", createHardwareType);
router.patch("/update/:id", updateHardwareType);
router.delete("/delete/:id", deleteHardwareType);

module.exports = router;
