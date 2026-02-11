const mongoose = require("mongoose");
require("dotenv").config();
const User = require("./models/User");
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/tourismApp";

(async () => {
  try {
    await mongoose.connect(MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true });
    const u = await User.findOne({ email: "A@gmail.com" }).lean();
    console.log(u ? JSON.stringify(u, null, 2) : "Admin not found");
  } catch (err) {
    console.error("Error:", err.message || err);
  } finally {
    await mongoose.disconnect();
  }
})();