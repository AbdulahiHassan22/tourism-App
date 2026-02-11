const jwt = require("jsonwebtoken");
const SECRET = process.env.JWT_SECRET || "devsecret";

// generate JWT with role included
function generateToken(user) {
  const payload = { id: String(user._id || user.id), email: user.email, role: user.role };
  return jwt.sign(payload, SECRET, { expiresIn: "7d" });
}

// middleware: verify JWT from Authorization header (debug logs)
function jwtAuth(req, res, next) {
  try {
    const auth = req.headers.authorization || req.headers.Authorization || "";
    console.log("[jwtAuth] Authorization header present:", !!auth);
    if (!auth || !auth.startsWith("Bearer ")) {
      console.warn("[jwtAuth] Missing or malformed Authorization header");
      return res.status(401).json({ error: "Unauthorized" });
    }
    const token = auth.split(" ")[1];
    let decoded;
    try {
      decoded = jwt.verify(token, SECRET);
    } catch (e) {
      console.warn("[jwtAuth] token verify failed:", e.message);
      return res.status(401).json({ error: "Invalid token" });
    }
    req.user = { id: decoded.id, email: decoded.email, role: decoded.role };
    console.log("[jwtAuth] decoded token:", req.user);
    return next();
  } catch (err) {
    console.error("[jwtAuth] unexpected error:", err);
    return res.status(500).json({ error: "Server error in auth" });
  }
}

// admin role guard
function adminOnly(req, res, next) {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });
  if (req.user.role !== "admin") return res.status(403).json({ error: "Forbidden - admin only" });
  return next();
}

module.exports = { generateToken, jwtAuth, adminOnly };
