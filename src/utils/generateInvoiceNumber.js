const Invoice = require("../models/invoice");

module.exports = async () => {
  const year = new Date().getFullYear();
  const financialYear = `${String(year).slice(-2)}-${String(year + 1).slice(-2)}`;
  const lastInvoice = await Invoice.findOne({
    invoiceNumber: { $regex: `^IND/${financialYear}/` },
  })
    .sort({ createdAt: -1 })
    .lean();

  const nextNumber = lastInvoice?.invoiceNumber
    ? Number(lastInvoice.invoiceNumber.split("/").pop()) + 1
    : 1000;

  return `IND/${financialYear}/${nextNumber}`;
};
