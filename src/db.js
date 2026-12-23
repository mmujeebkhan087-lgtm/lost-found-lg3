const mongoose = require('mongoose');
const config = require('./config');

async function connect(uri = config.mongoUri) {
  if (!uri) throw new Error('MONGODB_URI is required');
  await mongoose.connect(uri);
  console.log(`MongoDB connected: ${mongoose.connection.name}`);
}

async function disconnect() {
  await mongoose.disconnect();
}

module.exports = { connect, disconnect };
