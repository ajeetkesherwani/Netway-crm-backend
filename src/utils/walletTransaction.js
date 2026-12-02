const getWalletTransactionEffect = (amount, transactionType = "Credit") =>
  Number(amount || 0) * (transactionType === "Debit" ? -1 : 1);

module.exports = getWalletTransactionEffect;
