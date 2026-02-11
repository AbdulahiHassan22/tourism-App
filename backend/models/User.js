// ...existing code...
const mongoose = require("mongoose");

const providerInfoSchema = new mongoose.Schema({
  companyName: String,
  providerNumber: String, // optional unique provider id
  vatNumber: String,
  bio: String,
  // mobile payment numbers for providers
  hormuud: { type: String, default: "" },
  somnet: { type: String, default: "" },
  somtel: { type: String, default: "" },
}, { _id: false });

const touristInfoSchema = new mongoose.Schema({
  touristNumber: String, // optional id for tourists
  preferences: [String],
}, { _id: false });

const userSchema = new mongoose.Schema({
  name: { type: String, default: "" },
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ["tourist", "provider", "admin"], default: "tourist" },
  phone: { type: String, default: "" },
  // single location string (replace address.line1/line2)
  location: { type: String, default: "" },
  // sex field for tourist users: 'male' or 'female'
  sex: { type: String, enum: ["male", "female"], default: "" },
  profilePicture: { type: String, default: "" },
  emailVerified: { type: Boolean, default: false },
  emailVerifyToken: { type: String, default: "" },
  emailVerifyExpires: { type: Date, default: null },
  pushToken: { type: String, default: "" },
  isOnline: { type: Boolean, default: false },
  lastSeen: { type: Date, default: null },
  isSuspended: { type: Boolean, default: false },
  providerInfo: { type: providerInfoSchema, default: () => ({}) },
  touristInfo: { type: touristInfoSchema, default: () => ({}) },
}, { timestamps: true });

// hide passwordHash when converting to JSON
userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.passwordHash;
  return obj;
};

module.exports = mongoose.model("User", userSchema);
// ...existing code...