const jwt = require("jsonwebtoken");
const User = require("../models/User");
const JWT_SECRET = process.env.JWT_SECRET || "replace_with_secure_secret";

/**
 * requireAuth middleware
 * Expects Authorization: Bearer <token>
 * Verifies JWT and loads user into req.user
 */
async function requireAuth(req, res, next) {
  try {
    const auth = req.headers.authorization;
    if (!auth) return res.status(401).json({ error: "Unauthorized" });
    const parts = auth.split(" ");
    if (parts.length !== 2) return res.status(401).json({ error: "Invalid Authorization header" });
    const token = parts[1];
    const payload = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(payload.id);
    if (!user) return res.status(401).json({ error: "Invalid token user" });
    req.user = user;
    next();
  } catch (err) {
    console.error("requireAuth error:", err);
    return res.status(401).json({ error: "Unauthorized" });
  }
}

/**
 * requireAdmin middleware
 * Ensures req.user.role === 'admin'
 */
function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });
  if (req.user.role !== "admin") return res.status(403).json({ error: "Admin only" });
  next();
}

module.exports = { requireAuth, requireAdmin };
