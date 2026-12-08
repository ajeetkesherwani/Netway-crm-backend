const User = require("../../../models/user");
const AppError = require("../../../utils/AppError");
const bcrypt = require("bcryptjs");
const { createLog } = require("../../../utils/userLogActivity");
const UserPackage = require("../../../models/userPackage");
const addMonthsToDate = require("../../../utils/addMonthsToDate");
const { sendTemplateSMS } = require("../../../utils/smsService");
const Package = require("../../../models/package");
const { addIpacctUser, syncIpacctUserExpiry, resolvePoolDynamic } = require("../../../services/ipacctUserServices");
const Zone = require("../../../models/zone");
const { assignPlayboxPack } = require("../../../services/playboxServices");
const { createZiggTvUser, assignZiggTvPack } = require("../../../services/ziggtvServices");

// Assign package to user

async function userPackageAssign(userId, packageInfo) {
  const pkg = await Package.findById(packageInfo.packageId);

  if (!pkg) {
    throw new AppError("Package not found", 404);
  }

  const hasDuration = Number.isInteger(pkg.duration) && pkg.duration > 0;
  const startDate = hasDuration ? new Date() : pkg.fromDate;
  const endDate = hasDuration
    ? addMonthsToDate(startDate, pkg.duration)
    : pkg.toDate;

  const userPackage = new UserPackage({
    userId: userId,
    packageId: packageInfo.packageId,
    packageName: packageInfo.packageName,
    // basePrice: packageInfo.price,
    // cutomePrice: packageInfo.price,
    basePrice: Number(pkg.basePrice || pkg.offerPrice || 0),
    customPrice: Number(
      packageInfo.price || pkg.basePrice || pkg.offerPrice || 0
    ),
    validity: pkg.validity,
    status: "active",
    startDate,
    endDate,
    hasOtt: pkg.isOtt,
    hasIptv: pkg.isIptv,
  });

  await userPackage.save();

  return userPackage;
}

function generateUsername(name) {
  const upperName = name.trim().toUpperCase().replace(/\s+/g, "");
  const randomFour = Math.floor(1000 + Math.random() * 9000);
  return `${upperName}${randomFour}`;
}

exports.createUser = async (req, res, next) => {
  try {
    console.log("REQ BODY:", req.body);
    console.log("FILES:", req.files);

    /** ------------------------------
     * 1. Parse incoming JSON fields
     * ------------------------------*/
    const customer = JSON.parse(req.body.customer || "{}");
    const addresses = JSON.parse(req.body.addresses || "{}");
    const payment = JSON.parse(req.body.payment || "{}");
    const additional = JSON.parse(req.body.additional || "{}");

    /** ------------------------------
     * Mandatory Field Validations
     * ------------------------------*/
    if (!customer.name || !customer.name.trim()) {
      throw new AppError("Name is required", 400);
    }
    const customerUserId = (customer.UserId || customer.userId)?.trim();
    if (!customerUserId) {
      throw new AppError("User ID is required", 400);
    }
    // if (!customer.email || !customer.email.trim()) {
    //   throw new AppError("Email is required", 400);
    // }
    if (!customer.mobile || !customer.mobile.trim()) {
      throw new AppError("Mobile Number is required", 400);
    }
    if (!customer.password || !customer.password.trim()) {
      throw new AppError("Password is required", 400);
    }
    if (!customer.connectionType || !customer.connectionType.trim()) {
      throw new AppError("Connection Type is required", 400);
    }
    const hasInstaller =
      (Array.isArray(customer.installationBy) && customer.installationBy.length > 0) ||
      Boolean(customer.installationByName?.trim());
    if (!hasInstaller) {
      throw new AppError("Installation By is required", 400);
    }
    if (!customer.serviceOpted || !customer.serviceOpted.trim()) {
      throw new AppError("Service Opted is required", 400);
    }
    const billingAddr = addresses.billing || {};
    if (!billingAddr.addressLine1 || !billingAddr.addressLine1.trim()) {
      throw new AppError("Address Line 1 is required", 400);
    }
    if (!billingAddr.city || !billingAddr.city.trim()) {
      throw new AppError("City is required", 400);
    }
    if (!billingAddr.state || !billingAddr.state.trim()) {
      throw new AppError("State is required", 400);
    }
    if (!billingAddr.pincode || !billingAddr.pincode.trim()) {
      throw new AppError("Pincode is required", 400);
    }
    const areaId = (req.body.area || "").trim();
    if (!areaId) {
      throw new AppError("Area is required", 400);
    }
    const subZoneId = (req.body.subZone || "").trim();
    if (!subZoneId) {
      throw new AppError("Zone is required", 400);
    }

    /** ------------------------------
     * 2. Documents + Document Types
     * ------------------------------*/
    const uploadedFiles = req.files?.documents || [];
    console.log("UPLOADED FILES:", uploadedFiles);

    // Handle documentTypes (single or array) and documentTypes[] from form-data
    let documentTypes = [];

    if (req.body["documentTypes[]"]) {
      const arr = req.body["documentTypes[]"];
      documentTypes = Array.isArray(arr) ? arr : [arr];
    }

    if (req.body.documentTypes) {
      const arr = req.body.documentTypes;
      documentTypes.push(...(Array.isArray(arr) ? arr : [arr]));
    }

    if (!documentTypes.length && uploadedFiles.length > 0) {
      for (let i = 0; i < uploadedFiles.length; i++) {
        const key = `documentTypes[${i}]`;
        if (req.body[key]) documentTypes.push(req.body[key]);
      }
    }

    documentTypes = documentTypes.map(t => t?.trim()).filter(Boolean);

    console.log("DOCUMENT TYPES RECEIVED:", documentTypes);

    // Your valid document types
    const validDocTypes = [
      "Address Proof",
      "Profile Photo",
      "Addhar Card",
      "Passport",
      "Signature",
      "Pan Card",
      "Driving Licence",
      "GST",
      "Caf Form",
      "Other",
    ];


    // Group files by document type
    const documentMap = {};

    uploadedFiles.forEach((file, i) => {
      let type = "Other"; // default fallback

      if (i < documentTypes.length && documentTypes[i]) {
        const submittedType = documentTypes[i].trim();
        if (validDocTypes.includes(submittedType)) {
          type = submittedType;
        }
      }

      if (!documentMap[type]) {
        documentMap[type] = [];
      }
      documentMap[type].push(file.path.replace(/\\/g, "/"));
    });

    // Build final documents + enforce rule: multiple images ONLY for "Other"
    const finalDocuments = [];

    for (const [type, files] of Object.entries(documentMap)) {
      finalDocuments.push({
        documentType: type,
        documentImage: files, // array → single or multiple based on type
      });
    }

    console.log("FINAL DOCUMENTS:", finalDocuments);

    /** ------------------------------
     * 3. General Information
     * ------------------------------*/

    const rawPassword = customer.password;

    // Dynamically resolve pool Name from pool ID so the NAME is automatically saved in DB
    const rawPool = (customer.pool || customer.dynamicIpPool || req.body.pool || req.body.dynamicIpPool || "").toString().trim();
    let resolvedPoolName = rawPool;
    let resolvedPoolId = rawPool;

    if (rawPool) {
      try {
        let tempZoneId = 0;
        if (req.body.area) {
          const selectedZone = await Zone.findById(req.body.area).lean();
          if (selectedZone && selectedZone.ipacctZoneId) {
            tempZoneId = selectedZone.ipacctZoneId;
          }
        }
        const matched = await resolvePoolDynamic(rawPool, tempZoneId);
        if (matched && matched.name) {
          resolvedPoolName = matched.name;
          resolvedPoolId = matched.id;
          console.log(`[CRM] Converted Pool ID "${rawPool}" to Pool Name "${resolvedPoolName}" (ID=${resolvedPoolId})`);
        }
      } catch (poolErr) {
        console.error("Error resolving pool name in CreateUser:", poolErr.message);
      }
    }

    const generalInformation = {
      title: customer.title || "Mr",
      name: customer.name?.trim(),
      billingName: customer.billingName || customer.name,
      // username: customer.username || customer.phone,
      // username: generateUsername(customer.name),
      username: customerUserId,
      UserId: customerUserId,
      gender: customer.gender || "Male",
      password: rawPassword,
      plainPassword: rawPassword,
      email: customer.email,
      phone: customer.mobile,
      alternatePhone: customer.alternateMobile || "",
      ipactId: customer.accountId || "",
      serverType: customer.serverType || null,
      connectionType: customer.connectionType?.toLowerCase() || "other",
      selsExecutive: customer.selsExecutive || null,
      installationBy: customer.installationBy || [],
      installationByName: customer.installationByName || "",
      ipAdress: customer.ipAddress || "",
      pool: resolvedPoolName,
      ipType: customer.ipType || "Dynamic IP Pool",
      serialNo: customer.serialNo || "",
      macId: customer.macId || "",
      serviceOpted: ["intercom", "broadband", "coporate"].includes(
        customer.serviceOpted?.toLowerCase()
      )
        ? customer.serviceOpted.toLowerCase()
        : "broadband",
      stbNo: customer.stbNo || "",
      vcNo: customer.vcNo || "",
      circuitId: customer.circuitId || "",
      cafNo: "",
      gst: customer.gstNo || customer.gst || "",
      adharNo: (
        customer.aadharNo ||
        customer.adharNo ||
        customer.aadhaarNo ||
        additional.aadharNo ||
        additional.adharNo ||
        ""
      ).toString().trim(),
      panNumber: (
        customer.panNumber ||
        customer.panNo ||
        customer.pan ||
        customer.panCard ||
        customer.pancard ||
        additional.panNumber ||
        additional.panNo ||
        additional.pan ||
        req.body.panNumber ||
        req.body.panNo ||
        req.body.pan ||
        ""
      ).toString().trim(),
      address: "",
      pincode: "",
      state: "",
      district: "",

      country: "India",

      createdBy: {
        id: req.user._id,
        type: req.user.role,
      },

      createdFor: {
        id: req.user.role === "Admin"
          ? req.user._id
          : customer.createdFor?.id || req.user._id,

        type: req.user.role === "Admin"
          ? "Admin"
          : customer.createdFor?.type || "Self",
      },


      // createdFor: {
      //   id: customer.createdFor?.id || null,
      //   type: customer.createdFor?.type || "Self",
      // },
    };

    /** ------------------------------
     * 4. Address Details
     * ------------------------------*/
    const addressDetails = {
      billingAddress: {
        addressine1: addresses.billing.addressLine1 || "",
        addressine2: addresses.billing.addressLine2 || "",
        city: addresses.billing.city || "",
        state: addresses.billing.state || "",
        pincode: addresses.billing.pincode || "",
      },
      permanentAddress: {
        addressine1: addresses.permanent.addressLine1 || "",
        addressine2: addresses.permanent.addressLine2 || "",
        city: addresses.permanent.city || "",
        state: addresses.billing.state || "",
        pincode: addresses.billing.pincode || "",
      },
      installationAddress: {
        addressine1: addresses.installation.addressLine1 || "",
        addressine2: addresses.installation.addressLine2 || "",
        city: addresses.installation.city || "",
        state: addresses.billing.state || "",
        pincode: addresses.billing.pincode || "",
      },

      /** IMPORTANT — area must be ObjectId */
      area: areaId,
      subZone: subZoneId,
    };

    /** ------------------------------
     * 5. Package Information (Multiple Packages Supported)
     * ------------------------------*/
    let rawPackages = [];
    if (Array.isArray(customer.packages) && customer.packages.length > 0) {
      rawPackages = customer.packages;
    } else if (Array.isArray(customer.packageDetails) && customer.packageDetails.length > 0) {
      rawPackages = customer.packageDetails;
    } else if (customer.packageDetails?.packageId) {
      rawPackages = [customer.packageDetails];
    }

    const packageInfomation = rawPackages
      .filter((p) => p && p.packageId && p.packageId !== "null")
      .map((p) => ({
        packageId: p.packageId,
        packageName: p.packageName || "",
        price: String(p.packageAmount || p.price || "0"),
      }));

    if (packageInfomation.length === 0) {
      throw new AppError("At least one package is mandatory", 400);
    }

    /** ------------------------------
     * 6. Network Information
     * ------------------------------*/
    const isStaticUser =
      customer.ipType === "Static IP" ||
      customer.ipType?.toLowerCase() === "static";

    const networkInformation = {
      networkType: customer.networkType || "PPPOE",
      ipType: isStaticUser ? "Static IP" : "Dynamic IP Pool",
      statisIp:
        isStaticUser
          ? { nas: [""], category: "" }
          : undefined,
      dynamicIpPool: resolvedPoolName,
    };

    /** ------------------------------
     * 7. Additional Information
     * ------------------------------*/
    const additionalInformation = {
      dob: additional.dob || "",
      description: additional.description || "",
      ekyc: additional.ekYC ? "yes" : "no",
      notification: true,
      addPlan: true,
      addCharges: false,
    };

    /** ------------------------------
     * 8. Save User to DB
     * ------------------------------*/
    console.log("generalInformation", generalInformation);
    const newUser = await User.create({
      generalInformation,
      addressDetails,
      packageInfomation,
      networkInformation,
      additionalInformation,
      document: finalDocuments,
      status: additional.status ? "active" : "Inactive",
    });

    // Assign packages to user
    const assignedUserPackages = [];
    for (const pkgInfo of packageInfomation) {
      if (pkgInfo.packageId && pkgInfo.packageId !== "null") {
        assignedUserPackages.push(await userPackageAssign(newUser._id, pkgInfo));
      }
    }

    // ── IPACCT Integration ──────────────────────────────────────────
    try {
      // Find the first assigned package to get its IPACCT ID if any
      let ipacctPackageId = null;
      let ipacctPackageName = "";
      let ipacctFee = "0";
      let ipacctExpiryDate = null;
      if (packageInfomation.length > 0) {
        const firstPkg = await Package.findById(packageInfomation[0].packageId);
        if (firstPkg && firstPkg.IppactId) {
          ipacctPackageId = firstPkg.IppactId;
        }
        ipacctPackageName = firstPkg ? (firstPkg.name || "") : packageInfomation[0].packageName;
        ipacctFee = firstPkg ? String(firstPkg.basePrice || firstPkg.offerPrice || "0") : String(packageInfomation[0].price || "0");
        ipacctExpiryDate =
          assignedUserPackages[0]?.endDate || (firstPkg ? firstPkg.toDate : null);
      }

      // Find the selected zone to get its IPACCT ID
      let ipacctZoneId = 0;
      let ipacctZoneName = "";
      if (addressDetails.area) {
        const selectedZone = await Zone.findById(addressDetails.area);
        if (selectedZone && selectedZone.ipacctZoneId) {
          ipacctZoneId = selectedZone.ipacctZoneId;
        }
        if (selectedZone) {
          ipacctZoneName = selectedZone.zoneName || selectedZone.name || "TEST";
        }
      }

      console.log("---- STARTING IPACCT USER CREATION ----");
      const ipacctIp = (customer.ipAddress || generalInformation.ipAdress || "").trim();

      const ipacctRes = await addIpacctUser({
        name: generalInformation.name,
        address: addressDetails.billingAddress?.addressine1 || "",
        pin: addressDetails.billingAddress?.pincode || "",
        phone: generalInformation.phone,
        mobile: generalInformation.phone,
        username: generalInformation.username,
        password: generalInformation.plainPassword,
        email: generalInformation.email,
        packageId: ipacctPackageId,
        packageName: ipacctPackageName,
        fee: ipacctFee,
        expiryDate: ipacctExpiryDate,
        zoneid: ipacctZoneId,
        zonename: ipacctZoneName,
        ipAdress: ipacctIp,
        poolId: resolvedPoolId,
        poolName: resolvedPoolName,
        adharNo: generalInformation.adharNo,
        panNumber: generalInformation.panNumber,
      });
      console.log("---- IPACCT USER CREATION RESPONSE ----");
      console.log(JSON.stringify(ipacctRes, null, 2));
      console.log("---------------------------------------");

      if (ipacctRes && ipacctRes.return) {
        const ret = ipacctRes.return;

        // Extract id and cid. Depending on xml2js parsing, they might have a '_' property or be direct strings.
        const ipacctId = typeof ret.id === "object" ? (ret.id._ || ret.id) : ret.id;
        const ipacctCid = typeof ret.cid === "object" ? (ret.cid._ || ret.cid) : ret.cid;

        if (ipacctId && ipacctId !== "-1") {
          newUser.generalInformation.ipactId = ipacctId;
          newUser.generalInformation.ipacctCustomerId = ipacctCid;
          if (ipacctRes.allocatedIp && !newUser.generalInformation.ipAdress) {
            newUser.generalInformation.ipAdress = ipacctRes.allocatedIp;
          }
          if (ipacctRes.poolName && !newUser.generalInformation.pool) {
            newUser.generalInformation.pool = ipacctRes.poolName;
          }
          await newUser.save();
          console.log(`Saved IPACCT IDs to CRM User: ipactId=${ipacctId}, ipacctCustomerId=${ipacctCid}`);

          // The IPACCT add user API sometimes ignores the enddate or leaves it as 00.00.0000.
          // We immediately call the .59 sync expiry API (which works) to enforce the date!
          if (ipacctExpiryDate) {
            try {
              const expStr = new Date(ipacctExpiryDate).toISOString().split('T')[0];
              await syncIpacctUserExpiry(ipacctId, expStr);
              console.log(`Force-synced IPACCT expiry date to ${expStr} for new user ${ipacctId}`);
            } catch (err) {
              console.error("Failed to force-sync IPACCT expiry date:", err.message);
            }
          }
        } else {
          console.error("IPACCT rejected user creation:", ret.message || ret.code);
        }
      }
    } catch (ipacctErr) {
      console.error("Failed to create user in IPACCT:", ipacctErr.message);
    }
    // ────────────────────────────────────────────────────────────────

    // ── PlayBoxTV Integration (Moved to purchase/renew) ────────────
    /*
    try {
      if (packageInfomation.length > 0) {
        const firstPkg = await Package.findById(packageInfomation[0].packageId);
        if (firstPkg && firstPkg.isOtt && firstPkg.ottPackageId && firstPkg.ottPackageId.packId) {
          console.log("---- STARTING PLAYBOX USER CREATION ----");
          const playboxRes = await assignPlayboxPack(newUser, firstPkg.ottPackageId.packId);
          console.log("---- PLAYBOX USER CREATION SUCCESS ----");
          console.log(JSON.stringify(playboxRes, null, 2));
          console.log("----------------------------------------");
        }
      }
    } catch (playboxErr) {
      console.error("Failed to create user in PlayBox:", playboxErr.message);
    }
    */
    // ────────────────────────────────────────────────────────────────

    // ── ZiggTV Integration (Moved to purchase/renew) ───────────────
    /*
    try {
      console.log("---- STARTING ZIGGTV USER CREATION ----");
      const ziggtvRes = await createZiggTvUser(newUser);
      if (ziggtvRes && ziggtvRes.subscriberCode) {
        newUser.generalInformation.ziggtvUserId = ziggtvRes.subscriberCode;
        await newUser.save();
        console.log("Saved ZiggTV User ID:", ziggtvRes.subscriberCode);
      }
      
      if (packageInfomation.length > 0) {
        const firstPkg = await Package.findById(packageInfomation[0].packageId);
        if (firstPkg && firstPkg.isIptv && firstPkg.ipTvPackageId) {
          console.log("---- STARTING ZIGGTV PACKAGE ASSIGNMENT ----");
          const assignRes = await assignZiggTvPack(newUser, firstPkg.ipTvPackageId);
          console.log("---- ZIGGTV PACKAGE ASSIGN SUCCESS ----");
          console.log(JSON.stringify(assignRes, null, 2));
        }
      }
    } catch (ziggtvErr) {
      console.error("Failed to create user/assign pack in ZiggTV:", ziggtvErr.message);
    }
    */
    // ────────────────────────────────────────────────────────────────

    const createdByName =
      req.user?.name || req.user?.adminName || req.user?.role || "Unknown";
    const billingAddress = [
      addressDetails.billingAddress.addressine1,
      addressDetails.billingAddress.addressine2,
      addressDetails.billingAddress.city,
      addressDetails.billingAddress.state,
      addressDetails.billingAddress.pincode,
    ].filter(Boolean).join(", ");
    const installationAddress = [
      addressDetails.installationAddress.addressine1,
      addressDetails.installationAddress.addressine2,
      addressDetails.installationAddress.city,
      addressDetails.installationAddress.state,
      addressDetails.installationAddress.pincode,
    ].filter(Boolean).join(", ");

    await createLog({
      userId: newUser._id,
      type: "User Created",
      description: [
        `User created successfully: ${newUser.generalInformation.name}`,
        `Email: ${newUser.generalInformation.email || "Not provided"}`,
        `Phone: ${newUser.generalInformation.phone || "Not provided"}`,
        `User ID: ${newUser.generalInformation.UserId || "Not provided"}`,
        `Billing address: ${billingAddress || "Not provided"}`,
        `Installation address: ${installationAddress || "Not provided"}`,
        `Created by: ${createdByName}`,
      ].join(". "),
      details: {
        customerRecordId: newUser._id,
        customerName: newUser.generalInformation.name,
        email: newUser.generalInformation.email,
        phone: newUser.generalInformation.phone,
        userId: newUser.generalInformation.UserId,
        username: newUser.generalInformation.username,
        billingAddress: addressDetails.billingAddress,
        permanentAddress: addressDetails.permanentAddress,
        installationAddress: addressDetails.installationAddress,
        packages: (packageInfomation || []).map((pkg) => pkg.packageName).filter(Boolean),
        status: newUser.status,
        createdByName,
        createdByRole: req.user?.role || "Admin",
      },
      addedBy: {
        id: req.user?._id,
        role: req.user?.role || "Admin",
        name: createdByName,
      },
      ip: req.ip || req.headers["x-forwarded-for"],
      targetName: newUser.generalInformation.name,
    });

    /** ------------------------------
     * 9. Send SMS
     * ------------------------------*/
    try {
      const mobile = newUser.generalInformation.phone;

      if (mobile) {
        const planNames =
          packageInfomation.map((p) => p.packageName).filter(Boolean).join(", ") ||
          "Internet Plan";

        const smsRes = await sendTemplateSMS(
          mobile,
          "Your_account_created",
          {
            plan: planNames,
            username: newUser.generalInformation.username,
            password: newUser.generalInformation.plainPassword || customer.password || ""
          }
        );
        console.log("User creation SMS result:", smsRes);
      }
    } catch (error) {
      console.log("User creation SMS failed:", error.message);
    }



    return res.status(201).json({
      success: true,
      message: "Customer created successfully!",
      data: newUser,
    });
  } catch (err) {
    console.error("CREATE USER ERROR:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to create customer",
      error: err.message,
    });
  }
};
