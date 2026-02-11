const mongoose = require("mongoose");

const tourSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: String,
  location: { type: String },
  seatsAvailable: { type: Number, default: 0 },
  seatsBooked: { type: Number, default: 0 },
  price: { type: Number, required: true },
  image: { type: String },
  provider: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  scheduleDate: { type: Date },                    // new: date/time tour happens
  scheduleTime: { type: String },                   // human-friendly time (HH:MM)
  // duration stored as human-friendly string (matches frontend options like "half day", "1 week")
  duration: { type: String, default: '' },     // new: duration 
}, { timestamps: true });


module.exports = mongoose.model("Tour", tourSchema);
