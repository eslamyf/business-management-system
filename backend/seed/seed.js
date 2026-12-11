const { connectDB, disconnectDB } = require("../config/db");
const User = require("../models/User");
const Setting = require("../models/Setting");
const { ensureErpFoundation } = require("./erpSeed");

async function seed() {
  await connectDB();

  const adminEmail = (process.env.SEED_ADMIN_EMAIL || "admin@nexora.com").toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "Admin@123";
  const adminName = process.env.SEED_ADMIN_NAME || "Eng. Khaled Waleed";

  let admin = await User.findOne({ email: adminEmail });
  if (!admin) {
    admin = await User.create({
      name: adminName,
      email: adminEmail,
      password: adminPassword,
      role: "admin",
    });
    console.log(`Seeded admin account: ${adminEmail}`);
  } else {
    console.log(`Admin account already exists: ${adminEmail}`);
  }

  let settings = await Setting.findOne({ key: "default" });
  if (!settings) {
    await Setting.create({
      key: "default",
      updatedBy: admin._id,
    });
    console.log("Seeded default system settings.");
  }

  await ensureErpFoundation(admin._id);
  console.log("Ensured Egyptian ERP foundation (Company, Branch, CoA, Fiscal Year, Roles).");

  await disconnectDB();
}

if (require.main === module) {
  seed()
    .then(() => {
      console.log("Database seed completed successfully.");
      process.exit(0);
    })
    .catch((err) => {
      console.error("Database seed failed:", err);
      process.exit(1);
    });
}

module.exports = seed;
