const mongoose = require("mongoose");
const Listing = require("../models/listing.js");
const initData = require("./data.js");

// Atlas URL — Cloud Database
const MONGO_URL =
  "mongodb+srv://jobuser:Job12345@cluster0.5rlhhm1.mongodb.net/wanderlust?retryWrites=true&w=majority";

async function main() {
  await mongoose.connect(MONGO_URL);
  console.log("✅ Connected to MongoDB Atlas");

  await Listing.deleteMany({});
  console.log("🗑️ Old data cleared");

  await Listing.insertMany(initData.data);
  console.log("✅ 12 listings added to Atlas!");

  const count = await Listing.countDocuments();
  console.log("📊 Total listings in Atlas:", count);

  mongoose.connection.close();
  console.log("👋 Connection closed");
}

main().catch((err) => console.log("❌ Error:", err));