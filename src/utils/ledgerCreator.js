const creatorModelByRole = {
  Admin: "Admin",
  Reseller: "Retailer",
  Retailer: "Retailer",
  Lco: "Lco",
  Staff: "Staff",
  User: "User",
};

const getLedgerCreator = (actor) => ({
  createdById: actor?._id || null,
  createdByModel: creatorModelByRole[actor?.role] || null,
  createdByRole: actor?.roleName || actor?.role || "",
  createdByName:
    actor?.name ||
    actor?.adminName ||
    actor?.resellerName ||
    actor?.lcoName ||
    actor?.staffName ||
    "",
});

const getLedgerCreatorModel = (role) => creatorModelByRole[role] || null;

module.exports = { getLedgerCreator, getLedgerCreatorModel };
