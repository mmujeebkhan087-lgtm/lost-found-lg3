const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { User } = require('../../../models');
const { sign, authenticate, requireRole } = require('../../../middleware/auth');
const { str, oneOf } = require('../../../shared/validate');
const { bad, unauthorized, conflict } = require('../../../shared/errors');

const publicUser = (u) => ({ id: String(u._id), name: u.name, email: u.email, role: u.role });

async function createUser(body, role) {
  const name = str(body, 'name', { max: 100 });
  const email = str(body, 'email', { max: 200 }).toLowerCase();
  const password = str(body, 'password', { max: 200 });
  if (!/^\S+@\S+\.\S+$/.test(email)) throw bad("'email' is not a valid email address");
  if (password.length < 8) throw bad("'password' must be at least 8 characters");
  if (await User.exists({ email })) throw conflict('Email already registered');
  return User.create({ name, email, password_hash: bcrypt.hashSync(password, 10), role });
}

// Public sign-up always creates a student.
router.post('/auth/register', async (req, res) => {
  const user = await createUser(req.body || {}, 'student');
  res.status(201).json({ user: publicUser(user), token: sign(user) });
});

router.post('/auth/login', async (req, res) => {
  const email = str(req.body || {}, 'email').toLowerCase();
  const password = str(req.body || {}, 'password');
  const user = await User.findOne({ email });
  if (!user || !bcrypt.compareSync(password, user.password_hash)) throw unauthorized('Invalid email or password');
  res.json({ user: publicUser(user), token: sign(user) });
});

router.get('/auth/me', authenticate, async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) throw unauthorized();
  res.json(publicUser(user));
});

// Admin creates security-desk staff / other admins.
router.post('/users', authenticate, requireRole(), async (req, res) => {
  const role = oneOf(req.body || {}, 'role', ['admin', 'security', 'student']);
  res.status(201).json(publicUser(await createUser(req.body, role)));
});

router.get('/users', authenticate, requireRole(), async (_req, res) => {
  const users = await User.find().sort({ _id: 1 });
  res.json(users.map((u) => ({ ...publicUser(u), created_at: u.created_at })));
});

module.exports = router;
