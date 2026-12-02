const mongoose = require("mongoose");

const AddUserWalletSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      unique: true,
      sparse: true
    },
    totalAmount: {
      type: Number,
    },
    paymentDate: {
      type: Date,
      default: Date.now
    },
    amountToBePaid: {
      type: Number,
    },
    transactionType: {
      type: String,
      enum: ["Credit", "Debit"],
      default: "Credit",
    },
    fullPaid: {
      type: Boolean,
      default: false
    },
    dueAmount: {
      type: Number,
    },
    creditBalance: {
      type: Number,
      default: 0
    },
    paymentMode: {
      type: String,
      default: "Cash",
      required: true    
    },
    transactionNo: {
      type: String
    },
    comments: {
      type: String,
    },
    imageProof: {
      type: String,
      default: ""
    },
    sms: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true }
);

const AddUserWallet = mongoose.model("AddUserWallet", AddUserWalletSchema);

module.exports = AddUserWallet;