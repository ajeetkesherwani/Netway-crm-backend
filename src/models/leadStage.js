const mongoose = require("mongoose");

const leadStageSchema = new mongoose.Schema(
  {
    leadName: {
      type: String,
      required: [true, "Lead stage name is required"],
      trim: true,
      unique: true,
    },
    sortOrder: {
      type: Number,
      required: [true, "Sort order is required"],
      min: 0,
    },
    createdBy: {
      type: String,
      trim: true,
    },
    createdById: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: "createdByType",
    },
    createdByType: {
      type: String,
      enum: ["Admin", "Retailer", "Lco", "Staff"],
    },
    createdByRole: {
      type: String,
      trim: true,
    },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.LeadStage || mongoose.model("LeadStage", leadStageSchema);
