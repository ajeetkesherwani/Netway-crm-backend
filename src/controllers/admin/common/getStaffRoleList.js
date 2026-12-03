const Staff = require("../../../models/Staff");
const Retailer = require("../../../models/retailer");
const Lco = require("../../../models/lco");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const { successResponse } = require("../../../utils/responseHandler");

exports.getStaffRoleList = catchAsync(async (req, res, next) => {
    const user = req.user;
    let roles = [];

    switch (user.role) {
        // -------------------------------------------------
        // 1️⃣ ADMIN → Return Staff list (Staff Schema)
        // -------------------------------------------------
        case "Admin":
            roles = await Staff.find({}, "_id staffName name").lean(); 
            // console.log("Staff Roles for Admin:", roles);
            break;

        case "Staff": {
            const staffPermissions =
                typeof user.permissions?.get === "function"
                    ? user.permissions.get("staff")
                    : user.permissions?.staff;
            const canListStaff =
                typeof staffPermissions?.get === "function"
                    ? staffPermissions.get("Listing") === true
                    : staffPermissions?.Listing === true;

            if (!canListStaff) {
                return next(
                    new AppError("You do not have permission to access staff roles.", 403)
                );
            }

            roles = await Staff.find({}, "_id staffName name").lean();
            break;
        }

        // -------------------------------------------------
        // 2️⃣ RESELLER → Only Operator type inside Retailer.employeeAssociation
        // -------------------------------------------------
        case "Reseller":
            const reseller = await Retailer.findById(user._id).lean();
            if (!reseller) return next(new AppError("Reseller not found", 404));

            roles = reseller.employeeAssociation
                .filter(emp => emp.type === "Operator")
                .map(emp => ({
                    _id: emp._id,
                    staffName: emp.employeeName ? emp.employeeName : emp.name
                }));
            break;

        // -------------------------------------------------
        // 3️⃣ LCO → Only Operator type inside Lco.employeeAssociation
        // -------------------------------------------------
        case "Lco":
            const lco = await Lco.findById(user._id).lean();
            if (!lco) return next(new AppError("LCO not found", 404));

            roles = lco.employeeAssociation
                .filter(emp => emp.type === "Operator")
                .map(emp => ({
                    _id: emp._id,
                    staffName: emp.employeeName ? emp.employeeName : emp.name
                }));
            break;

        default:
            return next(new AppError("You do not have permission to access staff roles.", 403));
    }



    // const roles = await Role.find({
    //     roleName: {
    //         $not: {
    //             $regex: /^(admin|Reseller|Lco|Retailer|Manager|Operator)$/i,
    //         },
    //     },
    // }).select("roleName");

    // if (!roles || roles.length === 0) {
    //     return next(new AppError("No staff roles found.", 404));
    // }


    // console.log("Fetched Roles:", roles);

    successResponse(res, "Staff roles fetched successfully", roles);

});
