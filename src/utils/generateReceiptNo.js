const Payment = require("../models/payment");

module.exports = async () => {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const receiptNo = `RCPT-${Math.floor(1000 + Math.random() * 9000)}`;
    const exists = await Payment.exists({ ReceiptNo: receiptNo });
    if (!exists) return receiptNo;
  }

  throw new Error("Unable to generate a unique receipt number");
};
