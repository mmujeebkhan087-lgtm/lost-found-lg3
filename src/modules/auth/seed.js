const bcrypt = require('bcryptjs');
const { User, Category, Location, CI } = require('../../models');

const CATEGORIES = ['Electronics', 'Wallets & Cards', 'Keys', 'Bags', 'Clothing', 'Books & Stationery', 'Water Bottles', 'Other'];
const LOCATIONS = ['Library', 'Main Cafeteria', 'Block A', 'Block B', 'Sports Complex', 'Auditorium', 'Hostel Area', 'Parking'];
const upsertNames = (Model, names) => Model.bulkWrite(names.map((name) => ({
  updateOne: { filter: { name }, update: { $setOnInsert: { name } }, upsert: true, collation: CI },
})));

async function seedIfEmpty() {
  await upsertNames(Category, CATEGORIES);
  await upsertNames(Location, LOCATIONS);
  if (await User.countDocuments() === 0) {
    const adminPassword = process.env.SEED_ADMIN_PASSWORD;
    const securityPassword = process.env.SEED_SECURITY_PASSWORD;
    if (!adminPassword || !securityPassword) {
      throw new Error('Set SEED_ADMIN_PASSWORD and SEED_SECURITY_PASSWORD before first startup');
    }
    await User.create([
      { name: 'Campus Admin', email: process.env.SEED_ADMIN_EMAIL || 'admin@campus.edu', password_hash: await bcrypt.hash(adminPassword, 12), role: 'admin' },
      { name: 'Security Desk', email: process.env.SEED_SECURITY_EMAIL || 'security@campus.edu', password_hash: await bcrypt.hash(securityPassword, 12), role: 'security' },
    ]);
    console.log('Initial administrator and security accounts created.');
  }
}
module.exports = { seedIfEmpty };
