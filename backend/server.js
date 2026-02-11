const path = require('path');
const fs = require('fs');
const multer = require('multer');
// ...existing code...
const express = require('express');
const { generateToken, jwtAuth, adminOnly } = require('./auth_helpers');
const mongoose = require("mongoose");
const bodyParser = require("body-parser");
const cors = require("cors");
require("dotenv").config();
const Booking = require("./models/Booking");
const User = require("./models/User");
const Tour = require("./models/Tour");
const Message = require("./models/Message");
const Review = require("./models/Review");
const { confirmBookingOnChain, rejectBookingOnChain, initContract, storeReviewOnChain } = require("./blockchain");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const nodemailer = require("nodemailer");

const app = express();
app.use(cors());
app.use(bodyParser.json());
const SMTP_HOST = process.env.SMTP_HOST || "";
const SMTP_PORT = Number(process.env.SMTP_PORT || 587);
const SMTP_USER = process.env.SMTP_USER || "";
const SMTP_PASS = process.env.SMTP_PASS || "";
const SMTP_FROM = process.env.SMTP_FROM || SMTP_USER || "no-reply@example.com";
const APP_BASE_URL = process.env.APP_BASE_URL || "";
// Email verification disabled by default for local testing. Set EMAIL_VERIFICATION_DISABLED=false to enable.
const EMAIL_VERIFICATION_DISABLED = String(process.env.EMAIL_VERIFICATION_DISABLED || "true").toLowerCase() !== "false";

function getMailer() {
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_PORT === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS }
  });
}

async function sendVerifyEmail(to, token, baseUrl) {
  const transporter = getMailer();
  if (!transporter) throw new Error('SMTP not configured');
  const linkBase = baseUrl || APP_BASE_URL;
  const link = `${linkBase}/verify-email?token=${token}`;
  await transporter.sendMail({
    from: SMTP_FROM,
    to,
    subject: 'Verify your email',
    html: `<p>Thanks for registering.</p><p>Verify your email: <a href="${link}">${link}</a></p>`
  });
}
// --- UPLOADS SETUP (inserted) ---
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
app.use('/uploads', express.static(uploadsDir));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, Date.now().toString() + ext);
  }
});
const upload = multer({ storage });
// --- end UPLOADS SETUP ---

async function sendPushNotification(pushToken, { title, body, data }) {
  try {
    if (!pushToken) return;
    const payload = {
      to: pushToken,
      sound: 'default',
      title: title || 'New message',
      body: body || 'You have a new message',
      data: data || {}
    };
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) console.warn('[PUSH] failed', json);
  } catch (err) {
    console.warn('[PUSH] error', err?.message || err);
  }
}

// Simple request logger and health route for connectivity checks
app.use((req, res, next) => {
  console.log('[API]', req.method, req.path, 'Authorization:', String(req.headers.authorization || req.headers.Authorization || "<none>").slice(0,120));
  next();
});
app.get('/health', (req, res) => res.json({ ok: true }));

// Generic chat attachment upload
app.post('/chat-attachments', jwtAuth, upload.single('file'), async (req, res) => {
  try {
    if (!req.file?.filename) return res.status(400).json({ error: 'No file uploaded' });
    return res.json({ url: `/uploads/${req.file.filename}` });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/tourismApp";

mongoose.connect(MONGO_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
})
.then(() => console.log("âœ… MongoDB connected"))
.catch(err => console.error("âŒ MongoDB error:", err));

// Initialize contract (reads ABI & address if present)
initContract();

// recompute seatsBooked on a tour from all confirmed bookings to keep counts accurate
async function recomputeTourSeats(tourId) {
  if (!tourId) return;
  try {
    const result = await Booking.aggregate([
      { $match: { tour: new mongoose.Types.ObjectId(tourId), status: "Confirmed" } },
      { $group: { _id: null, seats: { $sum: { $ifNull: ["$seatsBooked", 1] } } } }
    ]);
    const seats = result?.[0]?.seats || 0;
    await Tour.findByIdAndUpdate(tourId, { seatsBooked: seats }).exec();
    console.log('[TOUR] seatsBooked recomputed for', String(tourId), seats);
  } catch (e) {
    console.error('[TOUR] recompute seats failed for', String(tourId), e?.message || e);
  }
}

function buildTourStartDate(tour) {
  if (!tour?.scheduleDate) return null;
  const date = new Date(tour.scheduleDate);
  if (isNaN(date.getTime())) return null;

  const timeStr = String(tour.scheduleTime || '').trim();
  if (timeStr) {
    const match = timeStr.match(/^(\d{1,2})(?::(\d{1,2}))?$/);
    if (match) {
      const hours = Number(match[1]);
      const minutes = Number(match[2] || 0);
      if (Number.isFinite(hours) && Number.isFinite(minutes)) {
        date.setHours(hours, minutes, 0, 0);
      }
    }
  }
  return date;
}

function computeRefundPolicy(amount, tourStart, nowMs = Date.now()) {
  const hourMs = 60 * 60 * 1000;
  const fullRefundHours = 48;
  const partialRefundHours = 24;
  const diffMs = tourStart.getTime() - nowMs;

  let percent = 0;
  if (diffMs >= fullRefundHours * hourMs) percent = 100;
  else if (diffMs >= partialRefundHours * hourMs) percent = 50;

  const baseAmount = Number(amount || 0);
  const refundAmount = Number((baseAmount * (percent / 100)).toFixed(2));

  const fullRefundBefore = new Date(tourStart.getTime() - fullRefundHours * hourMs);
  const partialRefundBefore = new Date(tourStart.getTime() - partialRefundHours * hourMs);

  return {
    percent,
    amount: refundAmount,
    policy: {
      fullRefundHours,
      partialRefundHours,
      tourStart: tourStart.toISOString(),
      fullRefundBefore: fullRefundBefore.toISOString(),
      partialRefundBefore: partialRefundBefore.toISOString()
    }
  };
}

// mount users router if present (optional)


// --- Auth helpers -------------------------------------------------
// Auth middleware
// ...existing code...
// ...existing code...

// verbose auth middleware (use one consistent middleware everywhere)
// debug endpoint: returns decoded token payload server-side
app.get('/debug-token', jwtAuth, (req, res) => {
  return res.json({ ok: true, user: req.user });
});

// patched /users with explicit logging and clearer errors
app.get('/users', jwtAuth, adminOnly, async (req, res) => {
  try {
    console.log('[USERS] req.user at entry:', req.user);
    if (!req.user) {
      console.warn('[USERS] no req.user');
      return res.status(401).json({ error: 'Unauthorized - no user' });
    }

    // if your code checks DB for user always, log DB lookup result
    const dbUser = await User.findById(req.user.id).select('-passwordHash -__v').lean().exec();
    console.log('[USERS] dbUser found:', dbUser ? { id: dbUser._id, role: dbUser.role, email: dbUser.email } : null);

    if (!dbUser) {
      return res.status(401).json({ error: 'Unauthorized - user not found' });
    }
    if (dbUser.role !== 'admin') {
      console.warn('[USERS] access denied for', dbUser.email, 'role:', dbUser.role);
      return res.status(403).json({ error: 'Admin only' });
    }

    const users = await User.find().select('-passwordHash -__v');
    return res.json(users);
  } catch (err) {
    console.error('[USERS] error', err);
    return res.status(500).json({ error: err.message });
  }
});

// list all users for chat (authenticated)
app.get('/users/all', jwtAuth, async (req, res) => {
  try {
    const users = await User.find().select('-passwordHash -__v');
    return res.json(users);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});
app.patch('/users/:id', jwtAuth, upload.single('profilePicture'), async (req, res) => {
  try {
    const id = req.params.id;
    // only owner or admin may update
    if (String(req.user.id) !== String(id) && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to update this user' });
    }

    // build updates from either multipart form fields or JSON body
    const updates = {};
    if (req.body.name !== undefined) updates.name = req.body.name;
    if (req.body.phone !== undefined) updates.phone = req.body.phone;
    if (req.body.location !== undefined) updates.location = req.body.location;
    if (req.body.email !== undefined && req.user.role === 'admin') updates.email = req.body.email; // only admin can change email
    if (req.body.sex !== undefined) {
      const val = String(req.body.sex || '').toLowerCase();
      if (!['male','female',''].includes(val)) return res.status(400).json({ error: 'Invalid sex' });
      updates.sex = val;
    }
    // provider payment numbers: map top-level fields into providerInfo
    if (req.body.hormuud !== undefined) updates['providerInfo.hormuud'] = req.body.hormuud;
    if (req.body.somnet !== undefined) updates['providerInfo.somnet'] = req.body.somnet;
    if (req.body.somtel !== undefined) updates['providerInfo.somtel'] = req.body.somtel;
    // allow admin to change role with validation
    if (req.user.role === 'admin' && req.body.role !== undefined) {
      const allowed = ['tourist','provider','admin'];
      if (!allowed.includes(String(req.body.role))) {
        return res.status(400).json({ error: 'Invalid role' });
      }
      updates.role = String(req.body.role);
    }
    const suspendValue = req.body.isSuspended !== undefined ? req.body.isSuspended : req.query?.isSuspended;
    if (req.user.role === 'admin' && suspendValue !== undefined) {
      const val = String(suspendValue).toLowerCase();
      updates.isSuspended = (val === 'true' || val === '1' || val === 'yes');
      if (updates.isSuspended) {
        updates.isOnline = false;
        updates.lastSeen = new Date();
      }
    }
    if (req.file && req.file.filename) {
      updates.profilePicture = `/uploads/${req.file.filename}`;
    } else if (req.body.profilePicture) {
      updates.profilePicture = req.body.profilePicture;
    }

    if (Object.keys(updates).length === 0) return res.status(400).json({ error: 'No updatable fields provided' });

    const updated = await User.findByIdAndUpdate(id, updates, { new: true }).select('-passwordHash -__v');
    if (!updated) return res.status(404).json({ error: 'User not found' });

    return res.json({ message: 'User updated', user: updated });
  } catch (err) {
    console.error('[PATCH /users/:id] error', err);
    return res.status(500).json({ error: err.message });
  }
});

// Admin delete user
app.delete('/users/:id', jwtAuth, adminOnly, async (req, res) => {
  try {
    const id = req.params.id;
    const user = await User.findByIdAndDelete(id).select('-passwordHash -__v');
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.json({ message: 'User deleted', user });
  } catch (err) {
    console.error('[DELETE /users/:id] error', err);
    return res.status(500).json({ error: err.message });
  }
});


// ...existing code...

// --- Auth routes -------------------------------------------------
// ...existing code...


// Public registration (accepts multipart form with field "profilePicture")
app.post('/register', upload.single('profilePicture'), async (req, res) => {
  try {
    const { name = '', email, password, phone = '', location = '', sex = '' } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    const exists = await User.findOne({ email }).lean().exec();
    if (exists) return res.status(400).json({ error: 'Email already registered' });

    const passwordHash = await bcrypt.hash(password, 10);

    const verifyToken = EMAIL_VERIFICATION_DISABLED ? '' : crypto.randomBytes(32).toString('hex');
    const userData = {
      name,
      email,
      passwordHash,
      phone,
      location,
      sex: ["male","female"].includes(String(sex)) ? String(sex) : "",
      role: 'tourist', // force tourist role for public registration
      emailVerified: EMAIL_VERIFICATION_DISABLED ? true : false,
      emailVerifyToken: verifyToken,
      emailVerifyExpires: EMAIL_VERIFICATION_DISABLED ? null : new Date(Date.now() + 1000 * 60 * 60 * 24)
    };

    if (req.file && req.file.filename) {
      userData.profilePicture = `/uploads/${req.file.filename}`;
    } else if (req.body.profilePicture) {
      userData.profilePicture = req.body.profilePicture;
    }

    const user = new User(userData);
    await user.save();

    if (!EMAIL_VERIFICATION_DISABLED) {
      const baseUrl = APP_BASE_URL || `${req.protocol}://${req.get('host')}`;
      await sendVerifyEmail(email, verifyToken, baseUrl);
    }

    // Do not return passwordHash
    const safe = user.toObject();
    delete safe.passwordHash;

    return res.status(201).json({ message: 'Registered', user: safe });
  } catch (err) {
    console.error('[POST /register] error', err);
    return res.status(500).json({ error: err.message });
  }
});

app.get('/verify-email', async (req, res) => {
  try {
    if (EMAIL_VERIFICATION_DISABLED) return res.send('<h3>Email verification is disabled</h3><p>You can close this page and sign in.</p>');
    const token = String(req.query.token || '');
    if (!token) return res.status(400).send('Invalid token');
    const user = await User.findOne({ emailVerifyToken: token, emailVerifyExpires: { $gt: new Date() } }).exec();
    if (!user) return res.status(400).send('Verification link is invalid or expired');
    user.emailVerified = true;
    user.emailVerifyToken = '';
    user.emailVerifyExpires = null;
    await user.save();
    return res.send('<h3>Email verified</h3><p>You can close this page and sign in.</p>');
  } catch (err) {
    return res.status(500).send('Verification failed');
  }
});

// resend verification email
app.post('/verify-email/resend', async (req, res) => {
  try {
    if (EMAIL_VERIFICATION_DISABLED) return res.json({ ok: true, message: 'Email verification disabled' });
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email) return res.status(400).json({ error: 'Email required' });

    const user = await User.findOne({ email }).exec();
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.emailVerified) return res.json({ ok: true, message: 'Email already verified' });

    const verifyToken = crypto.randomBytes(20).toString('hex');
    user.emailVerifyToken = verifyToken;
    user.emailVerifyExpires = new Date(Date.now() + 1000 * 60 * 60 * 24);
    await user.save();

    const baseUrl = APP_BASE_URL || `${req.protocol}://${req.get('host')}`;
    await sendVerifyEmail(email, verifyToken, baseUrl);
    return res.json({ ok: true, message: 'Verification email sent' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ...existing code...
app.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    const user = await User.findOne({ email });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });

    if (user.isSuspended) return res.status(403).json({ error: 'Account suspended' });

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

    if (!user.emailVerified && !EMAIL_VERIFICATION_DISABLED) return res.status(403).json({ error: 'Email not verified' });

    const token = generateToken(user);
    await User.findByIdAndUpdate(user._id, { isOnline: true, lastSeen: new Date() }).exec();
    return res.json({ message: 'Logged in', token, user: { id: user._id, email: user.email, role: user.role, name: user.name, phone: user.phone, location: user.location, sex: user.sex, profilePicture: user.profilePicture, pushToken: user.pushToken } });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/logout', jwtAuth, async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user.id, { isOnline: false, lastSeen: new Date() }).exec();
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/push-token', jwtAuth, async (req, res) => {
  try {
    const token = String(req.body?.token || "");
    if (!token) return res.status(400).json({ error: 'Missing token' });
    await User.findByIdAndUpdate(req.user.id, { pushToken: token }).exec();
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Create a review (tourist -> provider) and mark booking reviewed
app.post('/reviews', jwtAuth, async (req, res) => {
  try {
    const { bookingId, tourId, to, rating, text = '', intention = 'recommend' } = req.body || {};
    if (!bookingId || !tourId || !to || !rating) return res.status(400).json({ error: 'bookingId,tourId,to,rating required' });
    if (![1,2,3,4,5].includes(Number(rating))) return res.status(400).json({ error: 'rating must be 1-5' });

    // validate booking belongs to requester
    const booking = await Booking.findById(bookingId).exec();
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    if (String(booking.tour) !== String(tourId)) return res.status(400).json({ error: 'booking/tour mismatch' });
    if (String(booking.tourist) !== String(req.user.id)) return res.status(403).json({ error: 'Not owner of booking' });

    // ensure not double-review
    const existing = await Review.findOne({ bookingId }).exec();
    if (existing) return res.status(409).json({ error: 'Review already exists for this booking' });

    const r = new Review({ bookingId, tourId, from: req.user.id, to, rating: Number(rating), text: String(text || ''), intention: String(intention || 'recommend') });
    await r.save();

    // mark booking as reviewed
    booking.reviewed = true;
    booking.reviewedAt = new Date();
    booking.pendingReview = false;
    await booking.save();

    // attempt to store review on-chain (if contract supports it). update review doc with txHash/status
    try {
      r.blockchainStatus = 'submitted';
      await r.save();
      const result = await storeReviewOnChain(r);
      if (result && result.txHash) {
        r.blockchainStatus = 'mined';
        r.txHash = String(result.txHash || '');
        r.blockNumber = result.blockNumber || null;
        r.minedAt = result.minedAt || null;
        await r.save();
      }
    } catch (bcErr) {
      console.error('[POST /reviews] blockchain write failed', bcErr?.message || bcErr);
      try { r.blockchainStatus = 'failed'; await r.save(); } catch (e) {}
    }

    return res.status(201).json(r);
  } catch (err) {
    console.error('[POST /reviews] error', err);
    return res.status(500).json({ error: err.message });
  }
});

// get reviews by tour or by user
app.get('/reviews', async (req, res) => {
  try {
    const { tourId, userId } = req.query || {};
    const filter = {};
    if (tourId) filter.tourId = tourId;
    if (userId) filter.to = userId;
    const list = await Review.find(filter).sort({ createdAt: -1 }).populate('from', 'name profilePicture').lean().exec();
    // compute avg
    const avg = list.length ? (list.reduce((s, r) => s + (r.rating || 0), 0) / list.length) : 0;
    return res.json({ reviews: list, average: Number(avg.toFixed(2)), count: list.length });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /me â€” validate token and return full user record (no password)
app.get('/me', jwtAuth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.json(user.toJSON());
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// --- Admin endpoints -------------------------------------------------
// keep existing admin endpoint but accept name/phone/location
app.post('/admin/create-user', jwtAuth, upload.single('profilePicture'), async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
    const { name = "", email, password, role, phone = "", location = "", sex = "" } = req.body;
    if (!email || !password || !role) return res.status(400).json({ error: 'email,password,role required' });
    if (!['provider','tourist','admin'].includes(role)) return res.status(400).json({ error: 'invalid role' });
    const exists = await User.findOne({ email });
    if (exists) return res.status(409).json({ error: 'User already exists' });
    const hash = await bcrypt.hash(password, 10);
    const userData = { name, email, passwordHash: hash, role, phone, location, sex: ["male","female"].includes(String(sex)) ? String(sex) : "" };
    // accept profile picture either via multer (file) or direct path/string in body
    if (req.file && req.file.filename) {
      userData.profilePicture = `/uploads/${req.file.filename}`;
    } else if (req.body && req.body.profilePicture) {
      userData.profilePicture = req.body.profilePicture;
    }
    const user = new User(userData);
    await user.save();

    // generate token for created user (so the admin creating can hand token to new user OR for convenience)
    const token = generateToken(user);

    return res.status(201).json({
      message: 'User created',
      token, // <-- include token
      user: { id: user._id, email: user.email, role: user.role, name: user.name, phone: user.phone, location: user.location, sex: user.sex, profilePicture: user.profilePicture }
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Tours: list open to all; creation protected for provider role
app.get('/tours', async (req, res) => {
  try {
    const { providerId } = req.query || {};
    const isValidProvider = providerId && mongoose.Types.ObjectId.isValid(providerId);
    const filter = isValidProvider ? { provider: providerId } : {};
    const tours = await Tour.find(filter).populate('provider', 'email role name profileImage profilePicture');
    return res.json(tours);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Create tour: accept either JSON or multipart/form-data (with optional image file)
app.post('/tours', jwtAuth, upload.single('image'), async (req, res) => {
  try {
    if (req.user.role !== 'provider') return res.status(403).json({ error: 'Only providers can create tours' });

  // Debug: log whether multer populated req.file or if body.image arrived as an object
  console.log('[POST /tours] req.file:', req.file ? { filename: req.file.filename, mimetype: req.file.mimetype, size: req.file.size } : null);
  console.log('[POST /tours] typeof req.body.image:', typeof (req.body && req.body.image), 'body.image:', req.body && req.body.image);

  // If request came as multipart/form-data, fields will be in req.body and file in req.file
  // If request came as JSON, bodyParser.json() already populated req.body
  const body = req.body || {};

    // prefer values from body; coerce numeric fields with validation
  const title = body.title;
  if (!title || String(title).trim() === '') return res.status(400).json({ error: 'Title is required' });
    const description = body.description || '';
    const location = body.location || '';

    function parseNumberField(val) {
      if (val === undefined || val === null || val === '') return undefined;
      const n = Number(val);
      return Number.isFinite(n) ? n : NaN;
    }

    const price = parseNumberField(body.price);
    const seatsAvailable = parseNumberField(body.seatsAvailable) ?? 0;
  const scheduleDate = body.scheduleDate ? new Date(body.scheduleDate) : undefined;
  const scheduleTime = body.scheduleTime || undefined;
  const duration = body.duration !== undefined ? String(body.duration) : undefined;

  // validate required numeric fields
  if (price === undefined || Number.isNaN(price)) return res.status(400).json({ error: 'Valid price is required' });
  if (Number.isNaN(seatsAvailable)) return res.status(400).json({ error: 'Invalid seatsAvailable' });

    // handle uploaded file: store path as /uploads/<filename>
    let imagePath = body.image;
    if (req.file && req.file.filename) {
      imagePath = `/uploads/${req.file.filename}`;
    }

  const tourData = { title, description, price, location, seatsAvailable, image: imagePath, provider: req.user.id };
  if (scheduleDate) tourData.scheduleDate = scheduleDate;
  if (scheduleTime) tourData.scheduleTime = scheduleTime;
  if (duration !== undefined) tourData.duration = duration;

  const tour = new Tour(tourData);
    await tour.save();
    return res.status(201).json({ message: 'Tour created', tour });
  } catch (err) {
    console.error('[POST /tours] error', err);
    return res.status(400).json({ error: err.message });
  }
});

// Update a tour (provider owner or admin). Accepts multipart/form-data or JSON.
app.patch('/tours/:id', jwtAuth, upload.single('image'), async (req, res) => {
  try {
    const id = req.params.id;
    const tour = await Tour.findById(id).exec();
    if (!tour) return res.status(404).json({ error: 'Tour not found' });

    // only owner (provider) or admin may update
    if (String(tour.provider) !== String(req.user.id) && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to update this tour' });
    }

    const body = req.body || {};
    const updates = {};
    function parseNumberField(val) {
      if (val === undefined || val === null || val === '') return undefined;
      const n = Number(val);
      return Number.isFinite(n) ? n : NaN;
    }

    if (body.title !== undefined) updates.title = body.title;
    if (body.description !== undefined) updates.description = body.description;
    if (body.price !== undefined) {
      const p = parseNumberField(body.price);
      if (Number.isNaN(p)) return res.status(400).json({ error: 'Invalid price' });
      updates.price = p;
    }
    if (body.location !== undefined) updates.location = body.location;
    if (body.seatsAvailable !== undefined) {
      const s = parseNumberField(body.seatsAvailable);
      if (Number.isNaN(s)) return res.status(400).json({ error: 'Invalid seatsAvailable' });
      updates.seatsAvailable = s;
    }
    if (body.scheduleDate !== undefined) updates.scheduleDate = new Date(body.scheduleDate);
    if (body.scheduleTime !== undefined) updates.scheduleTime = body.scheduleTime;
    if (body.duration !== undefined) updates.duration = String(body.duration);

    // handle image upload
    if (req.file && req.file.filename) {
      // delete previous file if it was stored under /uploads
      try {
        if (tour.image && typeof tour.image === 'string' && tour.image.startsWith('/uploads/')) {
          const prev = path.join(__dirname, tour.image.replace(/^\//, ''));
          if (fs.existsSync(prev)) fs.unlinkSync(prev);
        }
      } catch (e) {
        console.warn('[PATCH /tours] failed to remove old image', e?.message || e);
      }
      updates.image = `/uploads/${req.file.filename}`;
    } else if (body.image !== undefined) {
      // allow replacing with a remote URL or clearing image
      updates.image = body.image;
    }

    if (Object.keys(updates).length === 0) return res.status(400).json({ error: 'No updatable fields provided' });

    const updated = await Tour.findByIdAndUpdate(id, updates, { new: true }).lean().exec();
    return res.json({ message: 'Tour updated', tour: updated });
  } catch (err) {
    console.error('[PATCH /tours/:id] error', err);
    return res.status(500).json({ error: err.message });
  }
});

// Delete a tour (provider owner or admin). Removes uploaded image file if present.
app.delete('/tours/:id', jwtAuth, async (req, res) => {
  try {
    const id = req.params.id;
    const tour = await Tour.findById(id).exec();
    if (!tour) return res.status(404).json({ error: 'Tour not found' });

    // only owner or admin may delete
    if (String(tour.provider) !== String(req.user.id) && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized to delete this tour' });
    }

    // remove uploaded file if exists
    try {
      if (tour.image && typeof tour.image === 'string' && tour.image.startsWith('/uploads/')) {
        const f = path.join(__dirname, tour.image.replace(/^\//, ''));
        if (fs.existsSync(f)) fs.unlinkSync(f);
      }
    } catch (e) {
      console.warn('[DELETE /tours] failed to remove file', e?.message || e);
    }

    await Tour.findByIdAndDelete(id).exec();
    return res.json({ message: 'Tour deleted' });
  } catch (err) {
    console.error('[DELETE /tours/:id] error', err);
    return res.status(500).json({ error: err.message });
  }
});

// Protect booking creation: attach tourist from token
app.post('/bookings', jwtAuth, async (req, res) => {
  try {
    const { tour: tourId, touristName, touristPhone, touristNationalId, amount, paymentRef, seatsBooked, note, bookingDate, passengers } = req.body || {};

    // prevent duplicate booking for same tourist and tour
    const existing = await Booking.findOne({ tour: tourId, tourist: req.user.id }).lean().exec();
    if (existing) {
      return res.status(409).json({ error: 'You already have a booking for this tour.' });
    }

    // normalize passengers array
    let pax = Array.isArray(passengers) ? passengers.map(p => ({
      name: String(p?.name || '').trim(),
      phone: String(p?.phone || '').trim(),
      sex: String(p?.sex || '').trim().toLowerCase()
    })).filter(p => p.name && p.phone) : [];

    const computedSeats = seatsBooked !== undefined ? Number(seatsBooked) : (pax.length || (req.body.seats || 1));

    const bookingData = {
      tourist: req.user.id,
      tour: tourId,
      touristName,
      touristPhone,
      touristNationalId,
      amount: amount !== undefined ? Number(amount) : undefined,
      paymentRef,
      seatsBooked: computedSeats,
      passengers: pax,
      note: note || "",
      bookingDate: bookingDate ? new Date(bookingDate) : new Date()
    };

    // If amount not provided, compute from tour price
    if (bookingData.amount === undefined) {
      const tour = await Tour.findById(tourId).select('price').lean().exec();
      const price = Number(tour?.price || 0);
      bookingData.amount = price * (bookingData.seatsBooked || 1);
    }

    const booking = new Booking(bookingData);
    await booking.save();
    return res.status(201).json({ message: 'Booking created', booking });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

app.get('/bookings', async (req, res) => {
  try {
    const { providerId, touristId } = req.query;
    let filter = {};

    if (touristId) {
      filter.tourist = touristId;
    } else if (providerId && mongoose.Types.ObjectId.isValid(providerId)) {
      // find provider's tours and return bookings for those tours
      const providerTours = await Tour.find({ provider: providerId }).select('_id').lean().exec();
      const tourIds = providerTours.map(t => t._id);
      filter.tour = { $in: tourIds };
    }

    const bookings = await Booking.find(filter)
      .populate({
        path: 'tour',
        select: 'title seatsAvailable seatsBooked provider image images cover location scheduleDate scheduleTime price',
        populate: { path: 'provider', select: 'name profileImage profilePicture providerInfo' }
      })
      .populate('tourist', 'name email profilePicture')
      .select('-__v')
      .lean()
      .exec();

    return res.json(bookings);
  } catch (err) {
    console.error('[GET /bookings] error', err);
    return res.status(500).json({ error: err.message });
  }
});

// Tourist cancels booking with refund policy
app.delete('/bookings/:id', jwtAuth, async (req, res) => {
  try {
    const id = req.params.id;
    const booking = await Booking.findById(id).populate('tour').exec();
    if (!booking) return res.status(404).json({ error: 'Booking not found' });

    const userId = String(req.user.id);
    const isOwner = String(booking.tourist) === userId;
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) return res.status(403).json({ error: 'Not authorized to cancel this booking' });

    const statusLower = String(booking.status || '').toLowerCase();
    if (statusLower.includes('cancel')) return res.status(400).json({ error: 'Booking already cancelled' });

    const tourStart = buildTourStartDate(booking.tour);
    if (!tourStart) return res.status(400).json({ error: 'Tour start time not set' });

    const { percent, amount, policy } = computeRefundPolicy(booking.amount, tourStart);

    booking.status = 'Cancelled';
    booking.refundPercent = percent;
    booking.refundAmount = amount;
    booking.cancelledAt = new Date();
    await booking.save();

    // keep seatsBooked accurate
    recomputeTourSeats(booking.tour?._id || booking.tour);

    return res.json({
      message: 'Booking cancelled',
      booking,
      refund: { percent, amount },
      policy
    });
  } catch (err) {
    console.error('[DELETE /bookings/:id] error', err);
    return res.status(500).json({ error: err.message });
  }
});

// Chat: list messages between current user and another user
app.get('/messages', jwtAuth, async (req, res) => {
  try {
    const userId = String(req.user.id);
    const withId = String(req.query.withId || "");
    if (!withId || !mongoose.Types.ObjectId.isValid(withId)) {
      return res.status(400).json({ error: 'Invalid withId' });
    }
    const msgs = await Message.find({
      participants: { $all: [userId, withId] }
    }).sort({ createdAt: 1 }).lean().exec();

    // mark messages as read when current user is receiver
    await Message.updateMany({
      sender: withId,
      receiver: userId,
      readAt: null
    }, { $set: { readAt: new Date() } }).exec();

    return res.json(msgs);
  } catch (err) {
    console.error('[GET /messages] error', err);
    return res.status(500).json({ error: err.message });
  }
});

// Chat: send message
app.post('/messages', jwtAuth, async (req, res) => {
  try {
    const sender = String(req.user.id);
    const receiver = String(req.body?.to || "");
    const text = String(req.body?.text || "");
    const attachmentUrl = String(req.body?.attachmentUrl || "");
    const attachmentType = String(req.body?.attachmentType || "");
    if (!receiver || !mongoose.Types.ObjectId.isValid(receiver)) {
      return res.status(400).json({ error: 'Invalid receiver' });
    }
    if (!text && !attachmentUrl) {
      return res.status(400).json({ error: 'Message empty' });
    }
    const msg = await Message.create({
      participants: [sender, receiver],
      sender,
      receiver,
      text,
      attachmentUrl,
      attachmentType,
      deliveredAt: new Date()
    });

    // send push notification when receiver is offline
    const receiverUser = await User.findById(receiver).select('pushToken isOnline name').lean().exec();
    if (receiverUser && !receiverUser.isOnline && receiverUser.pushToken) {
      const body = text ? text : (attachmentType ? `Sent an ${attachmentType}` : 'Sent a message');
      await sendPushNotification(receiverUser.pushToken, {
        title: `Message from ${req.user.name || 'User'}`,
        body,
        data: { withId: sender }
      });
    }

    return res.status(201).json(msg);
  } catch (err) {
    console.error('[POST /messages] error', err);
    return res.status(500).json({ error: err.message });
  }
});

// Delete a message (sender only)
app.delete('/messages/:id', jwtAuth, async (req, res) => {
  try {
    const msg = await Message.findById(req.params.id).exec();
    if (!msg) return res.status(404).json({ error: 'Message not found' });
    if (String(msg.sender) !== String(req.user.id)) return res.status(403).json({ error: 'Not authorized' });
    await Message.findByIdAndDelete(req.params.id).exec();
    return res.json({ message: 'Deleted' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Provider confirms booking: updates DB and writes to blockchain
app.put("/bookings/:id/confirm", jwtAuth, async (req, res) => {
  try {
    if (req.user.role !== 'provider') return res.status(403).json({ error: 'Only providers can confirm bookings' });
    // update booking status immediately so provider sees confirmation regardless of chain state
    const booking = await Booking.findByIdAndUpdate(req.params.id, { status: "Confirmed" }, { new: true });
    if (!booking) return res.status(404).json({ error: "Booking not found" });

    // respond now to client — do on-chain write asynchronously
    res.json({ message: 'Booking confirmed', booking });

    // update seatsBooked count for the tour
    recomputeTourSeats(booking.tour);

    // asynchronously attempt blockchain write and persist tx info if successful
    (async () => {
      try {
        // mark submitted
        try { await Booking.findByIdAndUpdate(booking._id, { $set: { blockchainStatus: 'submitted' } }).exec(); } catch (e) {}
        const result = await confirmBookingOnChain(booking);
        if (result && result.txHash) {
          try {
            await Booking.findByIdAndUpdate(booking._id, { $set: { txHash: result.txHash, blockchainStatus: 'mined', blockNumber: result.blockNumber || null, minedAt: result.minedAt || null } }).exec();
            console.log('[BOOKING] persisted tx info for', String(booking._id), result.txHash);
          } catch (dbErr) {
            console.error('[BOOKING] failed to persist tx info', dbErr);
          }
        }
      } catch (bcErr) {
        console.error('[BOOKING] blockchain write failed for', String(booking._id), bcErr?.message || bcErr);
        try { await Booking.findByIdAndUpdate(booking._id, { $set: { blockchainStatus: 'failed' } }).exec(); } catch (e) {}
      }
    })();
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Provider rejects booking: updates DB only
app.put("/bookings/:id/reject", jwtAuth, async (req, res) => {
  try {
    if (req.user.role !== 'provider') return res.status(403).json({ error: 'Only providers can reject bookings' });
    const booking = await Booking.findByIdAndUpdate(
      req.params.id,
      { status: "Rejected" },
      { new: true }
    );
    if (!booking) return res.status(404).json({ error: "Booking not found" });
    res.json({ message: "Booking rejected", booking });

    // keep seatsBooked accurate if previously confirmed or to ensure consistency
    recomputeTourSeats(booking.tour);

    // fire-and-forget on-chain reject
    (async () => {
      try {
        try { await Booking.findByIdAndUpdate(booking._id, { $set: { blockchainStatus: 'submitted' } }).exec(); } catch (e) {}
        const result = await rejectBookingOnChain(booking, req.body?.reason || "");
        if (result && result.txHash) {
          try {
            await Booking.findByIdAndUpdate(booking._id, { $set: { txHash: result.txHash, blockchainStatus: 'mined', blockNumber: result.blockNumber || null, minedAt: result.minedAt || null } }).exec();
            console.log('[BOOKING] persisted reject tx info for', String(booking._id), result.txHash);
          } catch (dbErr) {
            console.error('[BOOKING] failed to persist reject tx info', dbErr);
          }
        }
      } catch (bcErr) {
        console.error('[BOOKING] blockchain reject failed for', String(booking._id), bcErr?.message || bcErr);
        try { await Booking.findByIdAndUpdate(booking._id, { $set: { blockchainStatus: 'failed' } }).exec(); } catch (e) {}
      }
    })();
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Allow owners (tourist) to update certain booking fields (paymentRef, seatsBooked)
app.patch('/bookings/:id', jwtAuth, async (req, res) => {
  try {
    const id = req.params.id;
    const booking = await Booking.findById(id).exec();
    if (!booking) return res.status(404).json({ error: 'Booking not found' });

    // only booking owner or admin or provider who owns the tour may modify certain fields
    const userId = String(req.user.id);
    const isOwner = String(booking.tourist) === userId;
    const isAdmin = req.user.role === 'admin';
    // provider may update status/confirm via existing endpoints; allow provider to add notes? keep conservative

    if (!isOwner && !isAdmin) return res.status(403).json({ error: 'Not authorized to update this booking' });

    const updates = {};
    if (req.body.paymentRef !== undefined) updates.paymentRef = String(req.body.paymentRef || '');
    if (req.body.seatsBooked !== undefined) {
      const s = Number(req.body.seatsBooked);
      if (!Number.isFinite(s)) return res.status(400).json({ error: 'Invalid seatsBooked' });
      updates.seatsBooked = s;
    }

    if (Object.keys(updates).length === 0) return res.status(400).json({ error: 'No updatable fields provided' });

    const updated = await Booking.findByIdAndUpdate(id, updates, { new: true }).lean().exec();
    return res.json({ message: 'Booking updated', booking: updated });
  } catch (err) {
    console.error('[PATCH /bookings/:id] error', err);
    return res.status(500).json({ error: err.message });
  }
});
// ...existing code...

// Simple users listing (protected). Adjust role check as needed.
// Admin-only: uncomment role check. If you want public list, remove jwtAuth.



// ...existing code...
const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || '0.0.0.0';
app.listen(PORT, HOST, () => console.log(`ðŸš€ Backend running on http://${HOST}:${PORT}`));
// ...existing code...




