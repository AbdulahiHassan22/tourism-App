const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const User = require("./models/User");

async function createAdmin() {
  await mongoose.connect("mongodb://127.0.0.1:27017/tourismApp");
  
  const email = "Admin@gmail.com";
  const password = "123";
  const hash = await bcrypt.hash(password, 10);

  await User.deleteOne({ email });

  const admin = new User({
    email,
    name: "Administrator",
    passwordHash: hash,
    role: "admin",
    phone: "",
    location: ""
  });

  await admin.save();
  console.log("✅ Admin created:", admin);
  mongoose.disconnect();
}

createAdmin();
