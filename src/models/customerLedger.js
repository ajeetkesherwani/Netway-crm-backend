const mongoose = require("mongoose");

const customerLedgerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    sourceType: {
      type: String,
      enum: ["Invoice", "Payment"],
      required: true,
    },
    sourceId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    entryType: {
      type: String,
      enum: ["Invoice", "Payment"],
      required: true,
    },
    invoiceNumber: { type: String, default: "" },
    receiptNumber: { type: String, default: "" },
    entryDate: { type: Date, required: true },
    packageName: { type: String, default: "" },
    invoiceAmount: { type: Number, default: 0 },
    depositAmount: { type: Number, default: 0 },
    paidAmount: { type: Number, default: 0 },
    transactionType: {
      type: String,
      enum: ["Credit", "Debit"],
      default: "Credit",
    },
    paymentMode: { type: String, default: "" },
    paymentStatus: { type: String, default: "" },
    transactionNo: { type: String, default: "" },
    createdById: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: "createdByModel",
    },
    createdByModel: {
      type: String,
      enum: ["Admin", "Retailer", "Lco", "Staff", "User"],
    },
    createdByRole: { type: String, default: "" },
    balanceAfter: { type: Number, default: 0 },
  },
  { timestamps: true }
);

customerLedgerSchema.index(
  { sourceType: 1, sourceId: 1 },
  { unique: true }
);

module.exports =
  mongoose.models.CustomerLedger ||
  mongoose.model("CustomerLedger", customerLedgerSchema);
