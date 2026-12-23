const jwt = require('jsonwebtoken');
const config = require('../config');
const { unauthorized, forbidden } = require('../shared/errors');

function sign(user) {
  return jwt.sign({ sub: String(user._id), role: user.role, name: user.name }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

// Requires a valid Bearer token; sets req.user = { id, role, name }.
function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(unauthorized());
  try {
    const p = jwt.verify(token, config.jwtSecret);
    req.user = { id: p.sub, role: p.role, name: p.name };
    next();
  } catch {
    next(unauthorized('Invalid or expired token'));
  }
}

// Admin always passes; otherwise role must be listed.
const requireRole = (...roles) => (req, _res, next) => {
  if (req.user.role === 'admin' || roles.includes(req.user.role)) return next();
  next(forbidden());
};

const isStaff = (u) => u.role === 'admin' || u.role === 'security';

module.exports = { sign, authenticate, requireRole, isStaff };
