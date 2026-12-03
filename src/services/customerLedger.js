const CustomerLedger = require("../models/customerLedger");
const Invoice = require("../models/invoice");
const Payment = require("../models/payment");
require("../models/package");
const { getLedgerCreatorModel } = require("../utils/ledgerCreator");

const mapInvoiceCreatorModel = (role) =>
  getLedgerCreatorModel(role === "Reseller" ? "Retailer" : role);

const syncUserLedger = async (userId) => {
  const [invoices, payments] = await Promise.all([
    Invoice.find({ userId }).populate("package", "name").lean(),
    Payment.find({ userId }).lean(),
  ]);
  const invoicePaymentById = new Map(
    payments
      .filter((payment) => payment.invoiceId)
      .map((payment) => [String(payment.invoiceId), payment])
  );
  const paymentIsPlanPurchase = (payment) => {
    if (payment.paymentSource === "wallet_top_up") return false;
    return (
      payment.paymentSource === "plan_purchase" ||
      Boolean(payment.invoiceId) ||
      /plan (purchase|renewal) payment/i.test(payment.comment || "")
    );
  };
  const ledgerPayments = payments.filter(
    (payment) => !paymentIsPlanPurchase(payment)
  );

  const operations = [
    ...invoices.map((invoice) => {
      const associatedPayment = invoicePaymentById.get(String(invoice._id));
      return {
        updateOne: {
          filter: { sourceType: "Invoice", sourceId: invoice._id },
          update: {
            $set: {
              userId: invoice.userId,
              entryType: "Invoice",
              invoiceNumber: invoice.invoiceNumber || "",
              receiptNumber: associatedPayment?.ReceiptNo || "",
              entryDate: invoice.createdAt || new Date(),
              packageName:
                invoice.packageName || invoice.package?.name || "",
              invoiceAmount: Number(invoice.amount || 0),
              depositAmount: 0,
              paidAmount: Number(invoice.paidAmount || 0),
              transactionType: "Credit",
              paymentMode: associatedPayment?.PaymentMode || "",
              paymentStatus: invoice.paymentStatus || "",
              transactionNo: associatedPayment?.transactionNo || "",
              createdById: invoice.addedById || null,
              createdByModel: mapInvoiceCreatorModel(invoice.addedByType),
              createdByRole: invoice.addedByType || "",
            },
            $setOnInsert: {
              sourceType: "Invoice",
              sourceId: invoice._id,
            },
          },
          upsert: true,
        },
      };
    }),
    ...ledgerPayments.map((payment) => ({
      updateOne: {
        filter: { sourceType: "Payment", sourceId: payment._id },
        update: {
          $set: {
            userId: payment.userId,
            entryType: "Payment",
            invoiceNumber: "",
            receiptNumber: payment.ReceiptNo || "",
            entryDate: payment.PaymentDate || payment.createdAt || new Date(),
            packageName: "",
            invoiceAmount: 0,
            depositAmount: Number(payment.amountToBePaid || 0),
            paidAmount: Number(payment.amountToBePaid || 0),
            transactionType: payment.transactionType || "Credit",
            paymentMode: payment.PaymentMode || "",
            paymentStatus: payment.paymentStatus || "",
            transactionNo: payment.transactionNo || "",
            createdById: payment.addedById || null,
            createdByModel: payment.addedByType || null,
            createdByRole: payment.addedByRole || "",
          },
          $setOnInsert: {
            sourceType: "Payment",
            sourceId: payment._id,
          },
        },
        upsert: true,
      },
    })),
  ];

  if (operations.length > 0) {
    await CustomerLedger.bulkWrite(operations, { ordered: true });
  }

  await Promise.all([
    CustomerLedger.deleteMany({
      userId,
      sourceType: "Invoice",
      sourceId: { $nin: invoices.map((invoice) => invoice._id) },
    }),
    CustomerLedger.deleteMany({
      userId,
      sourceType: "Payment",
      sourceId: { $nin: ledgerPayments.map((payment) => payment._id) },
    }),
  ]);

  const chronologicalEntries = await CustomerLedger.find({ userId })
    .sort({ entryDate: 1, createdAt: 1, sourceType: 1 })
    .lean();
  let balance = 0;
  const balanceUpdates = chronologicalEntries.map((entry) => {
    if (entry.entryType === "Invoice") {
      balance += Number(entry.invoiceAmount || 0) - Number(entry.paidAmount || 0);
    } else {
      const amount = Number(entry.depositAmount || 0);
      balance += entry.transactionType === "Debit" ? amount : -amount;
    }

    return {
      updateOne: {
        filter: { _id: entry._id },
        update: { $set: { balanceAfter: balance } },
      },
    };
  });
  if (balanceUpdates.length > 0) {
    await CustomerLedger.bulkWrite(balanceUpdates, { ordered: true });
  }

  const entries = await CustomerLedger.find({ userId })
    .populate({
      path: "createdById",
      select:
        "name adminName staffName resellerName lcoName generalInformation.name",
    })
    .sort({ entryDate: -1, createdAt: -1 })
    .lean();

  const invoiceTotal = invoices.reduce(
    (total, invoice) => total + Number(invoice.amount || 0),
    0
  );
  const initialPaidTotal = invoices.reduce(
    (total, invoice) => total + Number(invoice.paidAmount || 0),
    0
  );
  const paymentTotal = ledgerPayments.reduce((total, payment) => {
    const amount = Number(payment.amountToBePaid || 0);
    return total + (payment.transactionType === "Debit" ? -amount : amount);
  }, 0);

  return {
    entries,
    totals: {
      invoiceAmount: invoiceTotal,
      paidAmount: initialPaidTotal + paymentTotal,
      balance,
    },
  };
};

module.exports = { syncUserLedger };
