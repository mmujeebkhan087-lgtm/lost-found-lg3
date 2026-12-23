const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { run, get } = require('../../database/sqlite');
const config = require('../../config');
const { bad, conflict } = require('../../shared/errors');
const { str } = require('../../shared/validate');

async function register(req, res, next) {
  try {
    const name = str(req.body, 'name', { max: 100 });
    const email = str(req.body, 'email', { max: 180 }).toLowerCase();
    const password = str(req.body, 'password', { max: 100 });
    if (!/^\S+@\S+\.\S+$/.test(email)) throw bad('A valid email is required');
    if (password.length < 8) throw bad('Password must contain at least 8 characters');
    if (await get('SELECT id FROM users WHERE email = ?', [email])) throw conflict('Email already registered');
    const id = crypto.randomBytes(12).toString('hex');
    const hash = await bcrypt.hash(password, 12);
    await run('INSERT INTO users(id,name,email,password_hash,role) VALUES(?,?,?,?,?)', [id,name,email,hash,'student']);
    res.status(201).json({ success: true, data: { id, name, email, role: 'student' } });
  } catch (e) { next(e); }
}
async function login(req, res, next) {
  try {
    const email = str(req.body, 'email', { max: 180 }).toLowerCase();
    const password = str(req.body, 'password', { max: 100 });
    const user = await get('SELECT * FROM users WHERE email = ?', [email]);
    if (!user || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ success: false, message: 'Invalid email or password' });
    const token = jwt.sign({}, config.jwtSecret, { subject: user.id, expiresIn: config.jwtExpiresIn });
    res.json({ success: true, data: { token, user: { id:user.id, name:user.name, email:user.email, role:user.role } } });
  } catch (e) { next(e); }
}
module.exports = { register, login };
