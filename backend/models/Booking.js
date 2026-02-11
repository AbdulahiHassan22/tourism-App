// models/Booking.js
const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema({
  tourist: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  tour: { type: mongoose.Schema.Types.ObjectId, ref: "Tour" },
  touristName: String,
  touristPhone: String,
  touristNationalId: String,
  amount: Number,
  seatsBooked: { type: Number, default: 1 }, // number of seats reserved
  passengers: [{ name: String, phone: String, sex: String }],
  note: { type: String, default: "" }, // details like '1 male, 1 female'
  paymentRef: { type: String, default: '' },
  status: { type: String, default: "Pending" }, // Pending, Confirmed, Rejected, Cancelled
  refundPercent: { type: Number, default: 0 }, // 0, 50, 100
  refundAmount: { type: Number, default: 0 },
  cancelledAt: { type: Date },
  pendingReview: { type: Boolean, default: false },
  reviewed: { type: Boolean, default: false },
  reviewedAt: { type: Date },
  txHash: { type: String, default: "" },
  blockchainStatus: { type: String, enum: ["none","submitted","mined","failed"], default: "none" }
  , bookingDate: { type: Date, default: Date.now },
  blockNumber: { type: Number, default: null },
  minedAt: { type: Date, default: null }
}, { timestamps: true });

module.exports = mongoose.model("Booking", bookingSchema);
