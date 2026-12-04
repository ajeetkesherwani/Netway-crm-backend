const mongoose = require('mongoose');

const PaymentSchema = new mongoose.Schema({
  ReceiptNo: {
    type: String,
    required: true,
    unique: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User', 
    required: true
  },
  invoiceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Invoice",
  },
  addedById: {
    type: mongoose.Schema.Types.ObjectId,
    refPath: "addedByType",
  },
  addedByType: {
    type: String,
    enum: ["Admin", "Retailer", "Lco", "Staff", "User"],
  },
  addedByRole: {
    type: String,
    default: "",
  },
  addedByName: {
    type: String,
    default: "",
  },
  paymentSource: {
    type: String,
    enum: ['plan_purchase', 'wallet_top_up']
  },
  transactionType: {
    type: String,
    enum: ['Credit', 'Debit']
  },
  walletAdjustmentEffect: {
    type: Number,
    default: 0
  },
  totalAmount: {
    type: Number,
    required: true
  },
  amountToBePaid: {
    type: Number,
    required: true
  },
  dueAmount: {
    type: Number,
    default: 0
  },
  PaymentDate: {
    type: Date,
    default: Date.now
  },
  PaymentMode: {
    type: String,
    // enum: ['Cash', 'Card', 'UPI', 'BankTransfer', 'Cheque', 'Other'], // you can modify as needed
    required: true
  },
  transactionNo: {
    type: String
  },
  comment: {
    type: String
  },
  paymentProof: {
    type: String // store file path or URL
  },
  paymentStatus: {
    type: String,
    enum: ['Pending', 'Completed', 'Failed', 'Refunded',"Paid", "Unpaid", "Partial", "ExtraPaid"],
    default: 'Pending'
  },
  gatewayReviewStatus: {
    type: String,
    enum: ["Unconfirmed", null],
    default: null,
  },
  fullPaid: {
    type: Boolean,
    default: false
  },
  sms: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Payment', PaymentSchema);
