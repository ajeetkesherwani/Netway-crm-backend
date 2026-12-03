const mongoose = require("mongoose");

const hardwareTypeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      unique: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      immutable: true,
    },
    createdById: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    createdByRole: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { versionKey: false }
);

module.exports = mongoose.model("HardwareType", hardwareTypeSchema);
