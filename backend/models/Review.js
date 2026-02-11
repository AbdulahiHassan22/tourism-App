const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true },
  tourId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tour', required: true },
  from: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  to: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  rating: { type: Number, min: 1, max: 5, required: true },
  text: { type: String, default: '' },
  intention: { type: String, enum: ['recommend','maybe','not_recommend','repeat'], default: 'recommend' },
  createdAt: { type: Date, default: Date.now },
  // blockchain tracking
  blockchainStatus: { type: String, enum: ['none','submitted','mined','failed'], default: 'none' },
  txHash: { type: String, default: '' }
  , blockNumber: { type: Number, default: null },
  minedAt: { type: Date, default: null }
}, { timestamps: true });

module.exports = mongoose.model('Review', reviewSchema);
