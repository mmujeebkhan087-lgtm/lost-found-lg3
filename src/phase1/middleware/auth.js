const jwt = require('jsonwebtoken');
const config = require('../../config');
const { get } = require('../../database/sqlite');

async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) return res.status(401).json({ success: false, message: 'Authentication token required' });
    const payload = jwt.verify(token, config.jwtSecret);
    const user = await get('SELECT id, name, email, role FROM users WHERE id = ?', [payload.sub]);
    if (!user) return res.status(401).json({ success: false, message: 'Account not found' });
    req.user = user;
    next();
  } catch (error) { next(error); }
}
const allow = (...roles) => (req, res, next) => roles.includes(req.user.role)
  ? next() : res.status(403).json({ success: false, message: 'You do not have permission' });
module.exports = { authenticate, allow };
